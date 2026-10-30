<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function sendProfileResponse(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    sendProfileResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        sendProfileResponse(['success' => false, 'error' => 'Not signed in'], 401);
    }

    $requestedUsername = $_GET['username'] ?? null;
    if ($requestedUsername !== null && (!is_string($requestedUsername) || trim($requestedUsername) === '')) {
        sendProfileResponse(['success' => false, 'error' => 'Username is required'], 400);
    }

    if ($requestedUsername === null) {
        $profileUser = $user;
    } else {
        $statement = $database->prepare(
            'SELECT uuid, username FROM users WHERE username = :username LIMIT 1'
        );
        $statement->execute([':username' => trim($requestedUsername)]);
        $profileUser = $statement->fetch();

        if ($profileUser === false) {
            sendProfileResponse(['success' => false, 'error' => 'Profile not found'], 404);
        }
    }

    $statement = $database->prepare(
        'SELECT users.email, profiles.description
         FROM users
         LEFT JOIN profiles ON profiles.uuid = users.uuid
         WHERE users.uuid = :uuid
         LIMIT 1'
    );
    $statement->execute([':uuid' => $profileUser['uuid']]);
    $profileDetails = $statement->fetch();

    if ($profileDetails === false) {
        sendProfileResponse(['success' => false, 'error' => 'Profile not found'], 404);
    }

    $statement = $database->prepare(
        "SELECT storyId, storyTitle
         FROM stories
         WHERE createdBy = :uuid AND status = 'published'
         ORDER BY storyId"
    );
    $statement->execute([':uuid' => $profileUser['uuid']]);
    $stories = $statement->fetchAll();

    $storiesAuthored = array_map(
        static fn(array $row): array => [
            'storyId' => (int)$row['storyId'],
            'storyTitle' => $row['storyTitle'],
        ],
        $stories
    );

    $earnedBadges = [];
    if ($storiesAuthored !== []) {
        $earnedBadges[] = 'first_story';
    }

    $statement = $database->prepare(
        "SELECT 1 FROM chapters c
         JOIN stories s ON s.storyId = c.storyId
         WHERE s.createdBy = :uuid AND c.status = 'published'
         LIMIT 1"
    );
    $statement->execute([':uuid' => $profileUser['uuid']]);
    if ($statement->fetchColumn() !== false) {
        $earnedBadges[] = 'first_chapter';
    }

    // Comments are created by the comment feature when it is first used.
    if ($database->query("SHOW TABLES LIKE 'comments'")->fetchColumn() !== false) {
        $statement = $database->prepare(
            'SELECT 1 FROM comments c
             JOIN stories s ON s.storyId = c.storyId
             WHERE c.userUuid = :reviewer AND s.createdBy <> :author
             LIMIT 1'
        );
        $statement->execute([
            ':reviewer' => $profileUser['uuid'],
            ':author' => $profileUser['uuid'],
        ]);
        if ($statement->fetchColumn() !== false) {
            $earnedBadges[] = 'first_review';
        }
    }

    sendProfileResponse([
        'success' => true,
        'username' => $profileUser['username'],
        'email' => $profileDetails['email'],
        'description' => $profileDetails['description'] ?? '',
        'stories_authored' => $storiesAuthored,
        'earned_badges' => $earnedBadges,
    ]);
} catch (Throwable $exception) {
    error_log('Profile error: ' . $exception->getMessage());
    sendProfileResponse(['success' => false, 'error' => 'Unable to retrieve profile'], 500);
}
