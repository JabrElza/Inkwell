<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/BookmarkStorage.php';
require_once __DIR__ . '/Genre.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    bookmarkResponse(405, false, 'Method not allowed');
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        bookmarkResponse(401, false, 'Authentication required');
    }
    ensureBookmarksTable($database);
    $statement = $database->prepare(
        "SELECT s.storyId, s.storyTitle, s.genre, s.coverUrl, u.username AS author,
                (SELECT COUNT(*) FROM chapters c WHERE c.storyId = s.storyId AND c.status = 'published') AS chapterCount
         FROM bookmarks b
         INNER JOIN stories s ON s.storyId = b.storyId AND s.status = 'published'
         INNER JOIN users u ON u.uuid = s.createdBy
         WHERE b.userUuid = :userUuid
         ORDER BY b.createdAt DESC, s.storyId DESC"
    );
    $statement->execute([':userUuid' => $user['uuid']]);
    $rows = $statement->fetchAll();
    $genres = genresForStories($database, array_map(static fn(array $row): int => (int) $row['storyId'], $rows));
    $stories = array_map(static fn(array $row): array => [
        'storyId' => (int) $row['storyId'],
        'storyTitle' => $row['storyTitle'],
        'genre' => $row['genre'],
        'genres' => $genres[(int) $row['storyId']] ?? [],
        'coverUrl' => $row['coverUrl'],
        'author' => $row['author'],
        'chapterCount' => (int) $row['chapterCount'],
    ], $rows);
    echo json_encode(['success' => true, 'stories' => $stories]);
} catch (Throwable $exception) {
    error_log('Get bookmarks error: ' . $exception->getMessage());
    bookmarkResponse(500, false, 'Unable to retrieve bookmarks');
}
