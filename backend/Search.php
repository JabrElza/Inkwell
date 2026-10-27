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

$tag = $_GET['has_all_tags'] ?? '';
$tagToGenre = [
    'action_adventure' => 'Action & Adventure',
    'comedy' => 'Comedy',
    'drama' => 'Drama',
    'fantasy' => 'Fantasy',
    'fiction' => 'Fiction',
    'fanfiction' => 'Fanfiction',
    'historical_fiction' => 'Historical Fiction',
    'horror' => 'Horror',
    'literary_fiction' => 'Literary Fiction',
    'mystery' => 'Mystery',
    'romance' => 'Romance',
    'sci_fi' => 'Science Fiction',
    'thriller' => 'Thriller',
    'young_adult' => 'Young Adult',
];

if (!is_string($tag) || ($tag !== '' && !isset($tagToGenre[$tag]))) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Invalid genre tag']);
    exit;
}

try {
    $database = getDatabaseConnection();
    $statement = $database->prepare(
        "SELECT stories.storyId, stories.storyTitle, stories.genre, stories.coverUrl, users.username AS author,
                (SELECT AVG(storyRatings.rating) FROM storyRatings
                 WHERE storyRatings.storyId = stories.storyId) AS rating,
                (SELECT COUNT(*) FROM chapters
                 WHERE chapters.storyId = stories.storyId
                   AND chapters.status = 'published') AS chapterCount
         FROM stories
         INNER JOIN users ON users.uuid = stories.createdBy
         WHERE stories.status = 'published'
           AND (:genre = '' OR EXISTS (
               SELECT 1 FROM storyGenres
               WHERE storyGenres.storyId = stories.storyId
                 AND storyGenres.genre = :genreMatch
           ))
         ORDER BY stories.storyId DESC"
    );
    $genre = $tag === '' ? '' : $tagToGenre[$tag];
    $statement->execute([':genre' => $genre, ':genreMatch' => $genre]);
    $rows = $statement->fetchAll();
    $genres = genresForStories($database, array_map(static fn(array $row): int => (int)$row['storyId'], $rows));
    $stories = array_map(
        static fn(array $story): array => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'author' => $story['author'],
            'description' => null,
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
