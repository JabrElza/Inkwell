<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json');

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        echo json_encode([
            'success' => false,
        ]);
        exit;
    }

    // findSessionUser doesn't return email, so fetch it separately here
    // rather than modifying the shared Auth.php used by other completed tasks.
    $statement = $database->prepare(
        'SELECT email FROM users WHERE uuid = :uuid'
    );
    $statement->execute([':uuid' => $user['uuid']]);
    $userRow = $statement->fetch();
    $email = $userRow['email'] ?? '';

    $statement = $database->prepare(
        'SELECT description FROM profiles WHERE uuid = :uuid'
    );
    $statement->execute([':uuid' => $user['uuid']]);
    $profile = $statement->fetch();

    $description = $profile['description'] ?? '';

    $statement = $database->prepare(
        "SELECT storyId, storyTitle FROM stories WHERE createdBy = :uuid AND status = 'published'"
    );
    $statement->execute([':uuid' => $user['uuid']]);
    $stories = $statement->fetchAll();

    $storiesAuthored = array_map(
        fn($row) => [
            'storyId' => (int)$row['storyId'],
            'storyTitle' => $row['storyTitle'],
        ],
        $stories
    );

    echo json_encode([
        'success' => true,
        'username' => $user['username'],
        'email' => $email,
        'description' => $description,
        'stories_authored' => $storiesAuthored,
    ]);
} catch (Throwable $exception) {
    error_log('Profile error: ' . $exception->getMessage());
    echo json_encode([
        'success' => false,
    ]);
}