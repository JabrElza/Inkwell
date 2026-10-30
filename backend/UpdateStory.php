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

    $storyId = filter_var(
        $input['storyId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    if ($storyId === false || $storyId === null) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Valid story ID is required',
        ]);
        exit;
    }

    if (
        !array_key_exists('storyTitle', $input) ||
        (!array_key_exists('genre', $input) && !array_key_exists('genres', $input)) ||
        !array_key_exists('storyStatus', $input) ||
        !is_string($input['storyTitle']) ||
        !is_string($input['storyStatus'])
    ) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid or incomplete story data',
        ]);
        exit;
    }

    $storyTitle = trim($input['storyTitle']);
    $genres = parseStoryGenres($input);
    $storyStatus = $input['storyStatus'];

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

    if (!in_array($storyStatus, ['draft', 'published'], true)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story status',
        ]);
        exit;
    }

    $statement = $database->prepare(
        'SELECT storyId, createdBy
         FROM stories
         WHERE storyId = :storyId'
    );

    $statement->execute([
        ':storyId' => $storyId,
    ]);

    $story = $statement->fetch();

    if (!$story) {
        http_response_code(404);
        echo json_encode([
            'success' => false,
            'error' => 'Story not found',
        ]);
        exit;
    }

    if ($story['createdBy'] !== $user['uuid']) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to update this story',
        ]);
        exit;
    }

    if ($storyStatus === 'published') {
        $statement = $database->prepare(
            "SELECT COUNT(*)
             FROM chapters
             WHERE storyId = :storyId
               AND status = 'published'"
        );

        $statement->execute([
            ':storyId' => $storyId,
        ]);

        if ((int)$statement->fetchColumn() === 0) {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'error' => 'A story must have at least one published chapter before it can be published',
            ]);
            exit;
        }
    }

    $database->beginTransaction();
    $statement = $database->prepare(
        'UPDATE stories
         SET storyTitle = :storyTitle,
             genre = :genre,
             status = :status
         WHERE storyId = :storyId'
    );

    $statement->execute([
        ':storyTitle' => $storyTitle,
        ':genre' => $genres[0] ?? null,
        ':status' => $storyStatus,
        ':storyId' => $storyId,
    ]);
    replaceStoryGenres($database, $storyId, $genres);
    $database->commit();

    echo json_encode([
        'success' => true,
        'story' => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $storyTitle,
            'genre' => $genres[0] ?? null,
            'genres' => $genres,
            'status' => $storyStatus,
        ],
    ]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log('Update story error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to update story',
    ]);
}
