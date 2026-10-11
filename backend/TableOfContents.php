<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';

header('Content-Type: application/json; charset=utf-8');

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
        "SELECT storyId
         FROM stories
         WHERE storyId = :storyId AND status = 'published'
         LIMIT 1"
    );
    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();

    if ($statement->fetch() === false) {
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'Story not found']);
        exit;
    }

    $statement = $database->prepare(
        "SELECT chapterId, chapterNum, chapterTitle
         FROM chapters
         WHERE storyId = :storyId AND status = 'published'
         ORDER BY chapterNum, chapterId"
    );
    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();

    $chapters = array_map(
        static fn(array $chapter): array => [
            'chapterId' => (int)$chapter['chapterId'],
            'chapterNum' => (int)$chapter['chapterNum'],
            'chapterTitle' => $chapter['chapterTitle'],
        ],
        $statement->fetchAll()
    );

    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
        'chapters' => $chapters,
    ]);
} catch (Throwable $exception) {
    error_log('Get table of contents error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to load table of contents']);
}
