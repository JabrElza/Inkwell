<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/BookmarkStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    bookmarkResponse(405, false, 'Method not allowed');
}

requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        bookmarkResponse(401, false, 'Authentication required');
    }
    $storyId = bookmarkStoryId();
    $statement = $database->prepare("SELECT storyId FROM stories WHERE storyId = :storyId AND status = 'published'");
    $statement->execute([':storyId' => $storyId]);
    if ($statement->fetch() === false) {
        bookmarkResponse(404, false, 'Story not found');
    }

    ensureBookmarksTable($database);
    // The composite primary key prevents duplicate bookmarks even under concurrent requests.
    $statement = $database->prepare(
        'INSERT IGNORE INTO bookmarks (userUuid, storyId) VALUES (:userUuid, :storyId)'
    );
    $statement->execute([':userUuid' => $user['uuid'], ':storyId' => $storyId]);
    if ($statement->rowCount() === 0) {
        bookmarkResponse(409, false, 'Story already bookmarked');
    }
    http_response_code(201);
    echo json_encode(['success' => true, 'storyId' => $storyId]);
} catch (Throwable $exception) {
    error_log('Add bookmark error: ' . $exception->getMessage());
    bookmarkResponse(500, false, 'Unable to add bookmark');
}
