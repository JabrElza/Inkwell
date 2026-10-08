
<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed',
    ]);
    exit;
}

try {
    $database = getDatabaseConnection();

    // Identify the logged-in user.
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    // Read JSON request body.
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

    // Require the complete story state.
    if (
        !array_key_exists('storyTitle', $input) ||
        !array_key_exists('genre', $input) ||
        !array_key_exists('storyStatus', $input) ||
        !is_string($input['storyTitle']) ||
        (
            $input['genre'] !== null &&
            !is_string($input['genre'])
        ) ||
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
    $genre = $input['genre'];
    $storyStatus = $input['storyStatus'];

    // Validate story title.
    if ($storyTitle === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story title is required',
        ]);
        exit;
    }

    // Validate genre.
    if ($genre !== null) {
        $genre = trim($genre);

        if ($genre === '' || strlen($genre) > 50) {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'error' => 'Invalid story genre',
            ]);
            exit;
        }
    }

    // Validate publication status.
    if (!in_array($storyStatus, ['draft', 'published'], true)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story status',
        ]);
        exit;
    }

    // Find the story and verify ownership.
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

    // Only the story's author may update it.
    if ($story['createdBy'] !== $user['uuid']) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to update this story',
        ]);
        exit;
    }
// A published story must have at least one published chapter.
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

    $publishedChapterCount = (int)$statement->fetchColumn();

    if ($publishedChapterCount === 0) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'A story must have at least one published chapter before it can be published',
        ]);
        exit;
    }
}
    // Update story metadata and publication status.
    $statement = $database->prepare(
        'UPDATE stories
         SET storyTitle = :storyTitle,
             genre = :genre,
             status = :status
         WHERE storyId = :storyId'
    );

    $statement->execute([
        ':storyTitle' => $storyTitle,
        ':genre' => $genre,
        ':status' => $storyStatus,
        ':storyId' => $storyId,
    ]);

    // Return the updated story state.
    echo json_encode([
        'success' => true,
        'story' => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $storyTitle,
            'genre' => $genre,
            'status' => $storyStatus,
        ],
    ]);

} catch (Throwable $exception) {
    error_log('Update story error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to update story',
    ]);
}
