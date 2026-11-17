<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Genre.php';
require_once __DIR__ . '/ReviewPriority.php';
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
    $sessionToken = getSessionToken();
    if ($sessionToken === null || !preg_match('/^[a-f0-9]{64}$/', $sessionToken)) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Not authenticated']);
        exit;
    }

    $database = getDatabaseConnection();
    $user = findSessionUser($database, $sessionToken);

    if ($user === null) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Not authenticated']);
        exit;
    }
    $userUuid = (string)$user['uuid'];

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

    // Get the list of authors this user follows
    $followStatement = $database->prepare(
        'SELECT followerOf FROM follows WHERE uuid = :uuid'
    );
    $followStatement->execute([':uuid' => $userUuid]);
    $followResult = $followStatement->fetch();

    if (!$followResult) {
        // User has no follow list yet
        echo json_encode([
            'success' => true,
            'stories' => [],
        ]);
        exit;
    }

    $followedAuthors = json_decode($followResult['followerOf'], true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($followedAuthors) || !array_is_list($followedAuthors)) {
        throw new RuntimeException('Invalid follow list');
    }
    foreach ($followedAuthors as $followedUuid) {
        if (!is_string($followedUuid)) {
            throw new RuntimeException('Invalid follow list');
        }
    }

    $followedAuthors = array_values(array_unique($followedAuthors));
    if ($followedAuthors === []) {
        echo json_encode([
            'success' => true,
            'stories' => [],
        ]);
        exit;
    }

    // Build the query to get stories from followed authors
    $followedPlaceholders = array_map(
        static fn(int $index): string => ':followed' . $index,
        array_keys($followedAuthors)
    );
    $placeholders = implode(',', $followedPlaceholders);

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
           AND stories.createdBy IN ($placeholders)
         ORDER BY stories.storyId DESC"
    );

    $parameters = [':userUuid' => $userUuid];
    foreach ($followedAuthors as $index => $followedAuthor) {
        $parameters[':followed' . $index] = $followedAuthor;
    }
    $statement->execute($parameters);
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
        $startedA = $a['progressChapterId'] !== null && (int)$a['progressPercentage'] > 0;
        $startedB = $b['progressChapterId'] !== null && (int)$b['progressPercentage'] > 0;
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
                && (int)$story['progressPercentage'] > 0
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
    error_log('Get following feed error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to load stories',
    ]);
}
