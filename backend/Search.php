<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Genre.php';

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

$useAny = array_key_exists('has_any_tags', $_GET);
$tagParam = $useAny ? $_GET['has_any_tags'] : ($_GET['has_all_tags'] ?? '');
$tagIds = is_string($tagParam) && $tagParam !== '' ? explode(',', $tagParam) : [];
if (!is_string($tagParam) || count(array_filter($tagIds, static fn(string $tag): bool => !isset(GENRE_TAGS[$tag]))) > 0) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Invalid genre tag']);
    exit;
}

try {
    $database = getDatabaseConnection();
    $tagIds = array_values(array_unique($tagIds));
    $genreFilters = [];
    $parameters = [];
    foreach ($tagIds as $index => $tagId) {
        $genreFilters[] = "(stories.genre = :legacyGenre{$index} OR EXISTS (
            SELECT 1 FROM storyGenres
            WHERE storyGenres.storyId = stories.storyId
              AND storyGenres.genre = :genreMatch{$index}
        ))";
        $parameters[":legacyGenre{$index}"] = GENRE_TAGS[$tagId];
        $parameters[":genreMatch{$index}"] = GENRE_TAGS[$tagId];
    }
    $genreWhere = $genreFilters === [] ? '' : 'AND (' . implode($useAny ? ' OR ' : ' AND ', $genreFilters) . ')';
    $statement = $database->prepare(
        "SELECT stories.storyId, stories.storyTitle, stories.description, stories.genre, stories.coverUrl, users.username AS author,
                (SELECT AVG(storyRatings.rating) FROM storyRatings
                 WHERE storyRatings.storyId = stories.storyId) AS rating,
                (SELECT COUNT(*) FROM chapters
                 WHERE chapters.storyId = stories.storyId
                   AND chapters.status = 'published') AS chapterCount
         FROM stories
         INNER JOIN users ON users.uuid = stories.createdBy
         WHERE stories.status = 'published'
           $genreWhere
         ORDER BY stories.storyId DESC"
    );
    $statement->execute($parameters);
    $rows = $statement->fetchAll();
    $genres = genresForStories($database, array_map(static fn(array $row): int => (int)$row['storyId'], $rows));
    $stories = array_map(
        static fn(array $story): array => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'author' => $story['author'],
            'description' => $story['description'],
            'genre' => $story['genre'],
            'genres' => $genres[(int)$story['storyId']] ?? [],
            'coverUrl' => $story['coverUrl'],
            'rating' => $story['rating'] === null ? null : round((float)$story['rating'], 1),
            'chapterCount' => (int)$story['chapterCount'],
        ],
        $rows
    );

    echo json_encode(['success' => true, 'stories' => $stories]);
} catch (Throwable $exception) {
    error_log('Search stories error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to search stories']);
}
