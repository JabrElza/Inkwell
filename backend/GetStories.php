<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Genre.php';
require_once __DIR__ . '/ReviewPriority.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    $userUuid = $user === null ? '' : (string)$user['uuid'];

    $database->exec(
        'CREATE TABLE IF NOT EXISTS StoryProgress (
            uuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            chapterId INT NULL,
            scrollPercentage TINYINT UNSIGNED NULL,
            PRIMARY KEY (uuid, storyId),
            INDEX story_progress_story_idx (storyId)
        ) ENGINE=InnoDB'
    );

    $statement = $database->prepare(
        "SELECT stories.storyId, stories.storyTitle, stories.description,
                stories.genre, stories.coverUrl, stories.createdBy,
                users.username AS author,
                StoryProgress.chapterId AS progressChapterId,
                StoryProgress.scrollPercentage AS progressPercentage,
                (SELECT AVG(storyRatings.rating)
                 FROM storyRatings
                 WHERE storyRatings.storyId = stories.storyId) AS rating,
                (SELECT COUNT(*)
                 FROM chapters
                 WHERE chapters.storyId = stories.storyId
                   AND chapters.status = 'published') AS chapterCount
         FROM stories
         INNER JOIN users ON users.uuid = stories.createdBy
         LEFT JOIN StoryProgress
           ON StoryProgress.uuid = :userUuid
          AND StoryProgress.storyId = stories.storyId
         WHERE stories.status = 'published'
         ORDER BY stories.storyId DESC"
    );
    $statement->execute([':userUuid' => $userUuid]);

    $rows = $statement->fetchAll();

    // Calculate priority once per author rather than once per story.
    $authorScores = [];

    foreach ($rows as $row) {
        $authorUuid = $row['createdBy'];

        if (!array_key_exists($authorUuid, $authorScores)) {
            $count = getQualifyingReviewCount($database, $authorUuid);
            $priority = reviewPriorityFromCount($count);
            $authorScores[$authorUuid] = $priority['boostScore'];
        }
    }

    // Unread stories appear first; author priority and story age break ties.
    usort($rows, static function (array $a, array $b) use ($authorScores): int {
        $startedA = $a['progressChapterId'] !== null;
        $startedB = $b['progressChapterId'] !== null;
        $scoreA = $authorScores[$a['createdBy']] ?? 0;
        $scoreB = $authorScores[$b['createdBy']] ?? 0;

        return ($startedA <=> $startedB)
            ?: ($scoreB <=> $scoreA)
            ?: ((int)$b['storyId'] <=> (int)$a['storyId']);
    });

    $genres = genresForStories(
        $database,
        array_map(
            static fn(array $row): int => (int)$row['storyId'],
            $rows
        )
    );

    $stories = array_map(
        static fn(array $story): array => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'author' => $story['author'],
            'description' => $story['description'],
            'genre' => $story['genre'],
            'genres' => $genres[(int)$story['storyId']] ?? [],
            'coverUrl' => $story['coverUrl'],
            'rating' => $story['rating'] === null
                ? null
                : round((float)$story['rating'], 1),
            'chapterCount' => (int)$story['chapterCount'],
            'readState' => $story['progressChapterId'] !== null
                ? 'started'
                : 'unread',
            'readingProgress' => $story['progressChapterId'] !== null
                ? (int)$story['progressPercentage']
                : null,
        ],
        $rows
    );

    echo json_encode([
        'success' => true,
        'stories' => $stories,
    ]);
} catch (Throwable $exception) {
    error_log('Get stories error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to load stories',
    ]);
}