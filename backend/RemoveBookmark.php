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
    ensureBookmarksTable($database);
    $statement = $database->prepare(
        'DELETE FROM bookmarks WHERE userUuid = :userUuid AND storyId = :storyId'
    );
    $statement->execute([':userUuid' => $user['uuid'], ':storyId' => $storyId]);
    if ($statement->rowCount() === 0) {
        bookmarkResponse(404, false, 'Bookmark not found');
    }
    echo json_encode(['success' => true, 'storyId' => $storyId]);
} catch (Throwable $exception) {
    error_log('Remove bookmark error: ' . $exception->getMessage());
    bookmarkResponse(500, false, 'Unable to remove bookmark');
}
