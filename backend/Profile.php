<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/CityStorage.php';
require_once __DIR__ . '/ProfilePictureStorage.php';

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

    ensureCityColumn($database);
    $statement = $database->prepare(
        'SELECT users.email, profiles.city, profiles.description, COALESCE(profiles.isHidden, 0) AS isHidden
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

    $isOwner = $profileUser['uuid'] === $user['uuid'];
    $isHidden = (bool)$profileDetails['isHidden'];
    if ($isHidden && !$isOwner) {
        sendProfileResponse(['success' => false, 'error' => 'Profile is private'], 404);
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
    $publishedStoryCount = count($storiesAuthored);
    if ($publishedStoryCount >= 1) {
        $earnedBadges[] = 'first_story';
    }
    if ($publishedStoryCount >= 3) {
        $earnedBadges[] = 'three_stories';
    }

    $statement = $database->prepare(
        "SELECT COUNT(*) FROM chapters c
         JOIN stories s ON s.storyId = c.storyId
         WHERE s.createdBy = :uuid AND c.status = 'published'"
    );
    $statement->execute([':uuid' => $profileUser['uuid']]);
    $publishedChapterCount = (int)$statement->fetchColumn();
    if ($publishedChapterCount >= 1) {
        $earnedBadges[] = 'first_chapter';
    }
    if ($publishedChapterCount >= 5) {
        $earnedBadges[] = 'five_chapters';
    }

    $statement = $database->prepare(
        "SELECT COUNT(*) FROM chapters c
         JOIN stories s ON s.storyId = c.storyId
         WHERE s.createdBy = :uuid AND s.status = 'published' AND c.status = 'published'"
    );
    $statement->execute([':uuid' => $profileUser['uuid']]);
    $publicChapterCount = (int)$statement->fetchColumn();

    if ($database->query("SHOW TABLES LIKE 'comments'")->fetchColumn() !== false) {
        $statement = $database->prepare(
            'SELECT COUNT(*) FROM comments c
             JOIN stories s ON s.storyId = c.storyId
             WHERE c.userUuid = :reviewer AND s.createdBy <> :author'
        );
        $statement->execute([
            ':reviewer' => $profileUser['uuid'],
            ':author' => $profileUser['uuid'],
        ]);
        $reviewCount = (int)$statement->fetchColumn();
        if ($reviewCount >= 1) {
            $earnedBadges[] = 'first_review';
        }
        if ($reviewCount >= 5) {
            $earnedBadges[] = 'five_reviews';
        }
    }

    if ($database->query("SHOW TABLES LIKE 'storyRatings'")->fetchColumn() !== false) {
        $statement = $database->prepare(
            'SELECT COUNT(*) FROM storyRatings r
             JOIN stories s ON s.storyId = r.storyId
             WHERE r.userId = :reader AND s.createdBy <> :author'
        );
        $statement->execute([
            ':reader' => $profileUser['uuid'],
            ':author' => $profileUser['uuid'],
        ]);
        $ratingCount = (int)$statement->fetchColumn();
        if ($ratingCount >= 1) {
            $earnedBadges[] = 'first_rating';
        }
        if ($ratingCount >= 5) {
            $earnedBadges[] = 'five_ratings';
        }
    }

    sendProfileResponse([
        'success' => true,
        'username' => $profileUser['username'],
        'email' => $isOwner ? $profileDetails['email'] : null,
        'description' => $profileDetails['description'] ?? '',
        'city' => $isOwner ? ($profileDetails['city'] ?? '') : '',
        'hidden' => $isHidden,
        'isHidden' => $isHidden,
        'stories_authored' => $storiesAuthored,
        'earned_badges' => $earnedBadges,
        'statistics' => [
            'publishedStories' => $publishedStoryCount,
            'publishedChapters' => $publicChapterCount,
        ],
        'profilePictureUrl' => profilePictureUrl($database, $profileUser['uuid']),
    ]);
} catch (Throwable $exception) {
    error_log('Profile error: ' . $exception->getMessage());
    sendProfileResponse(['success' => false, 'error' => 'Unable to retrieve profile'], 500);
}
