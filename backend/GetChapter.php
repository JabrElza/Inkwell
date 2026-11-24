<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/ChapterAudioStorage.php';

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

$chapterId = filter_var(
    $_GET['chapterId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);

if ($chapterId === false || $chapterId === null) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Valid chapterId is required']);
    exit;
}

try {
    $database = getDatabaseConnection();
    $statement = $database->prepare(
        "SELECT chapters.chapterId, chapters.storyId, chapters.chapterNum,
                chapters.chapterTitle, chapters.chapterBody
         FROM chapters
         INNER JOIN stories ON stories.storyId = chapters.storyId
         WHERE chapters.chapterId = :chapterId
           AND chapters.status = 'published'
           AND stories.status = 'published'
         LIMIT 1"
    );
    $statement->bindValue(':chapterId', $chapterId, PDO::PARAM_INT);
    $statement->execute();
    $chapter = $statement->fetch();

    if ($chapter === false) {
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'Chapter not found']);
        exit;
    }

    echo json_encode([
        'success' => true,
        'chapter' => [
            'chapterId' => (int)$chapter['chapterId'],
            'storyId' => (int)$chapter['storyId'],
            'chapterNum' => (int)$chapter['chapterNum'],
            'chapterTitle' => $chapter['chapterTitle'],
            'chapterBody' => $chapter['chapterBody'],
            'audioUrl' => chapterAudioUrlForChapter($database, (int)$chapter['chapterId'], (int)$chapter['storyId']),
        ],
    ]);
} catch (Throwable $exception) {
    error_log('Get chapter error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to load chapter']);
}
