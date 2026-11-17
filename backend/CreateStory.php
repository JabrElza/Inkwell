<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Genre.php';

header('Content-Type: application/json');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed',
    ]);
    exit;
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid JSON request body',
        ]);
        exit;
    }

    if (!isset($input['storyTitle']) || !is_string($input['storyTitle'])) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story title is required',
        ]);
        exit;
    }

    $storyTitle = trim($input['storyTitle']);
    $description = $input['description'] ?? '';
    $genres = parseStoryGenres($input);

    if ($storyTitle === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story title is required',
        ]);
        exit;
    }

    if (!is_string($description) || mb_strlen($description) > 2000) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Description must be 2000 characters or fewer']);
        exit;
    }

    $description = trim($description);

    if ($genres === null) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story genre',
        ]);
        exit;
    }

    $database->beginTransaction();
    // Serialize title changes for one author, including concurrent creates and renames.
    $authorLock = $database->prepare('SELECT uuid FROM users WHERE uuid = :uuid FOR UPDATE');
    $authorLock->execute([':uuid' => $user['uuid']]);
    $duplicate = $database->prepare(
        'SELECT 1 FROM stories WHERE createdBy = :createdBy AND TRIM(storyTitle) = :storyTitle LIMIT 1'
    );
    $duplicate->execute([':createdBy' => $user['uuid'], ':storyTitle' => $storyTitle]);
    if ($duplicate->fetchColumn()) {
        $database->rollBack();
        http_response_code(409);
        echo json_encode(['success' => false, 'error' => 'You already have a story with this title']);
        exit;
    }
    $statement = $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, description, genre, status)
         VALUES (:createdBy, :storyTitle, :description, :genre, :status)'
    );

    $statement->execute([
        ':createdBy' => $user['uuid'],
        ':storyTitle' => $storyTitle,
        ':description' => $description,
        ':genre' => $genres[0] ?? null,
        ':status' => 'draft',
    ]);

    $storyId = (int)$database->lastInsertId();
    replaceStoryGenres($database, $storyId, $genres);
    $database->commit();

    http_response_code(201);
    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
        'description' => $description,
        'genres' => $genres,
    ]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log('Create story error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to create story',
    ]);
}
