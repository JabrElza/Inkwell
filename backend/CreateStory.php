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

    $storyTitle = trim((string)($input['storyTitle'] ?? ''));
    $genres = parseStoryGenres($input);

    if ($storyTitle === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story title is required',
        ]);
        exit;
    }

    if ($genres === null) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story genre',
        ]);
        exit;
    }

    $database->beginTransaction();
    $statement = $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, genre, status)
         VALUES (:createdBy, :storyTitle, :genre, :status)'
    );

    $statement->execute([
        ':createdBy' => $user['uuid'],
        ':storyTitle' => $storyTitle,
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
