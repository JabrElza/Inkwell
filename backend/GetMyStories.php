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

    $statement = $database->prepare(
        "SELECT
            s.storyId,
            s.storyTitle,
            s.description,
            s.genre,
            s.status,
            s.coverUrl,
            (
                SELECT COUNT(DISTINCT c.chapterId)
                FROM chapters c
                WHERE c.storyId = s.storyId
            ) AS chapterCount,
            (
                SELECT COUNT(DISTINCT c.chapterId)
                FROM chapters c
                WHERE c.storyId = s.storyId
                  AND c.status = 'published'
            ) AS publishedChapterCount
         FROM stories s
         WHERE s.createdBy = :createdBy
         ORDER BY s.storyId DESC"
    );

    $statement->execute([
        ':createdBy' => $user['uuid'],
    ]);

    $rows = $statement->fetchAll();
    $genres = genresForStories($database, array_map(static fn(array $row): int => (int)$row['storyId'], $rows));
    $stories = array_map(
        static fn(array $story): array => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'description' => $story['description'],
            'genre' => $story['genre'],
            'genres' => $genres[(int)$story['storyId']] ?? [],
            'status' => $story['status'],
            'coverUrl' => $story['coverUrl'],
            'chapterCount' => (int)$story['chapterCount'],
            'publishedChapterCount' => (int)$story['publishedChapterCount'],
        ],
        $rows
    );

    echo json_encode([
        'success' => true,
        'stories' => $stories,
    ]);
} catch (Throwable $exception) {
    error_log('Get my stories error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to load your stories',
    ]);
}
