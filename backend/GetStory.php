<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Genre.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ReportStorage.php';
require_once __DIR__ . '/ChapterAudioStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

$storyId = filter_var(
    $_GET['storyId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);

if ($storyId === false || $storyId === null) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Valid storyId is required']);
    exit;
}

try {
    $database = getDatabaseConnection();
    $statement = $database->prepare(
        "SELECT stories.storyId, stories.storyTitle, stories.description, stories.genre, stories.coverUrl, users.username AS author,
                (SELECT AVG(storyRatings.rating)
                 FROM storyRatings
                 WHERE storyRatings.storyId = stories.storyId) AS rating
         FROM stories
         INNER JOIN users ON users.uuid = stories.createdBy
         WHERE stories.storyId = :storyId AND stories.status = 'published'
         LIMIT 1"
    );
    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();
    $story = $statement->fetch();

    if ($story === false) {
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'Story not found']);
        exit;
    }

    $genres = genresForStories($database, [(int)$story['storyId']]);

    $statement = $database->prepare(
        "SELECT chapterId, chapterNum, chapterTitle
         FROM chapters
         WHERE storyId = :storyId AND status = 'published'
         ORDER BY chapterNum, chapterId"
    );
    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();
    $audioUrls = chapterAudioUrlsForStory($database, (int)$story['storyId']);
    $chapters = array_map(
        static fn(array $chapter): array => [
            'chapterId' => (int)$chapter['chapterId'],
            'chapterNum' => (int)$chapter['chapterNum'],
            'chapterTitle' => $chapter['chapterTitle'],
            'hasAudio' => isset($audioUrls[(int)$chapter['chapterId']]),
        ],
        $statement->fetchAll()
    );

    $user = findSessionUser($database, getSessionToken());
    $reported = $user !== null && userHasReportedStory($database, $user['uuid'], (int)$story['storyId']);

    echo json_encode([
        'success' => true,
        'story' => [
            'storyId' => (int)$story['storyId'],
            'storyTitle' => $story['storyTitle'],
            'author' => $story['author'],
            'description' => $story['description'],
            'genre' => $story['genre'],
            'genres' => $genres[(int)$story['storyId']] ?? [],
            'coverUrl' => $story['coverUrl'],
            'rating' => $story['rating'] === null ? null : round((float)$story['rating'], 1),
            'chapters' => $chapters,
            'reported' => $reported,
        ],
    ]);
} catch (Throwable $exception) {
    error_log('Get story error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to load story']);
}
