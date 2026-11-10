<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Genre.php';

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed',
    ]);
    exit;
}

// Validate story ID.
$storyId = filter_var(
    $_GET['storyId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);

if ($storyId === false || $storyId === null) {
    http_response_code(400);
    echo json_encode([
        'success' => false,
        'error' => 'Valid storyId is required',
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

    // Creators and registered collaborators may load the private editor story.
    $statement = $database->prepare(
        'SELECT storyId, storyTitle, description, genre, status, coverUrl, createdBy,
                (SELECT username FROM users WHERE uuid = stories.createdBy) AS creatorUsername
         FROM stories
         WHERE storyId = :storyId
           AND (createdBy = :createdBy OR EXISTS (
               SELECT 1 FROM storyCollaborators sc
               WHERE sc.storyId = stories.storyId AND sc.userUuid = :collaboratorUuid
           ))
         LIMIT 1'
    );

    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->bindValue(':createdBy', $user['uuid']);
    $statement->bindValue(':collaboratorUuid', $user['uuid']);
    $statement->execute();

    $story = $statement->fetch();

    if ($story === false) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to view this story',
        ]);
        exit;
    }

    $genres = genresForStories($database, [(int)$story['storyId']]);

    echo json_encode([
        'success' => true,
        'story' => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'description' => $story['description'],
            'genre' => $story['genre'],
            'genres' => $genres[(int)$story['storyId']] ?? [],
            'status' => $story['status'],
            'coverUrl' => $story['coverUrl'],
            'createdBy' => $story['createdBy'],
            'creatorUsername' => $story['creatorUsername'],
            'isOwner' => $story['createdBy'] === $user['uuid'],
            'isCollaborator' => $story['createdBy'] !== $user['uuid'],
        ],
    ]);

} catch (Throwable $exception) {
    error_log('Get my story error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to load your story',
        'debug' => $exception->getMessage(),
    ]);
}
