<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ChapterAudioStorage.php';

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

$storyId = filter_var(
    $_GET['storyId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);

if ($storyId === false || $storyId === null) {
    http_response_code(400);

    echo json_encode([
        'success' => false,
        'error' => 'Valid storyId is required',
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
        'SELECT storyId, createdBy
         FROM stories
         WHERE storyId = :storyId
         LIMIT 1'
    );

    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();

    $story = $statement->fetch();

    if ($story === false) {
        http_response_code(404);

        echo json_encode([
            'success' => false,
            'error' => 'Story not found',
        ]);
        exit;
    }

    $accessStatement = $database->prepare(
        'SELECT 1 FROM storyCollaborators WHERE storyId = :storyId AND userUuid = :userUuid'
    );
    $accessStatement->execute([':storyId' => $storyId, ':userUuid' => $user['uuid']]);
    if ($story['createdBy'] !== $user['uuid'] && $accessStatement->fetchColumn() === false) {
        http_response_code(403);

        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to access chapters for this story',
        ]);
        exit;
    }

    $audioUrls = chapterAudioUrlsForStory($database, $storyId);

    /*
     * The author sees one working version of each logical chapter:
     *
     * - a draft row, when one exists;
     * - otherwise, the published row.
     *
     * A published row is excluded whenever that same chapterId has a
     * draft row. This prevents the editor from displaying Chapter 1 twice.
     */
    $statement = $database->prepare(
        "SELECT c.chapterId,
                c.storyId,
                c.chapterNum,
                c.chapterTitle,
                c.chapterBody,
                c.status
         FROM chapters c
         WHERE c.storyId = :storyId
           AND (
               c.status = 'draft'
               OR (
                   c.status = 'published'
                   AND NOT EXISTS (
                       SELECT 1
                       FROM chapters d
                       WHERE d.chapterId = c.chapterId
                         AND d.status = 'draft'
                   )
               )
           )
         ORDER BY c.chapterNum ASC, c.chapterId ASC"
    );

    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();

    $chapters = array_map(
        static fn(array $chapter): array => [
            'chapterId' => (int)$chapter['chapterId'],
            'storyId' => (int)$chapter['storyId'],
            'chapterNum' => (int)$chapter['chapterNum'],
            'chapterTitle' => $chapter['chapterTitle'],
            'chapterBody' => $chapter['chapterBody'],
            'status' => $chapter['status'],
            'audioUrl' => $audioUrls[(int)$chapter['chapterId']] ?? null,
        ],
        $statement->fetchAll()
    );

    echo json_encode([
        'success' => true,
        'chapters' => $chapters,
    ]);
} catch (Throwable $exception) {
    error_log('Get chapters error: ' . $exception->getMessage());

    http_response_code(500);

    echo json_encode([
        'success' => false,
        'error' => 'Unable to load chapters',
    ]);
}
