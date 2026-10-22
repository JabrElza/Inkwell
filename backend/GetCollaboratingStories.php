<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

function sendJsonResponse(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    sendJsonResponse(405, [
        'success' => false,
        'error' => 'Method not allowed',
    ]);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        sendJsonResponse(401, [
            'success' => false,
            'error' => 'Authentication required',
        ]);
    }

    $statement = $database->prepare(
        'SELECT s.storyId,
                s.storyTitle,
                s.genre,
                s.status,
                s.createdBy,
                creator.username AS creatorUsername,
                sc.addedAt
         FROM storyCollaborators sc
         INNER JOIN stories s ON s.storyId = sc.storyId
         INNER JOIN SignUp creator ON creator.uuid = s.createdBy
         WHERE sc.userUuid = :userUuid
         ORDER BY sc.addedAt DESC, s.storyId DESC'
    );
    $statement->execute([':userUuid' => $user['uuid']]);

    $stories = [];

    while ($story = $statement->fetch()) {
        $stories[] = [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'genre' => $story['genre'],
            'status' => $story['status'],
            'createdBy' => $story['createdBy'],
            'creatorUsername' => $story['creatorUsername'],
            'addedAt' => $story['addedAt'],
        ];
    }

    sendJsonResponse(200, [
        'success' => true,
        'stories' => $stories,
    ]);
} catch (Throwable $exception) {
    error_log('Get collaborating stories error: ' . $exception->getMessage());

    sendJsonResponse(500, [
        'success' => false,
        'error' => 'Unable to retrieve collaborating stories',
    ]);
}
