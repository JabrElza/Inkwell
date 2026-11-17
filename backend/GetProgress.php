<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

header('Content-Type: application/json; charset=utf-8');
sendNoCacheHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

if (array_diff(array_keys($_GET), ['storyId']) !== []) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'Unexpected query parameter']);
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
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode(['success' => false, 'error' => 'Not logged in']);
        exit;
    }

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
    $userUuid = $user['uuid'];

    // Check if the story exists
    $storyCheck = $database->prepare('SELECT storyId FROM stories WHERE storyId = :storyId LIMIT 1');
    $storyCheck->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $storyCheck->execute();

    if ($storyCheck->fetch() === false) {
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'Story not found']);
        exit;
    }

    // Opening the story counts as started, even before the reader scrolls.
    $insertStatement = $database->prepare(
        'INSERT INTO StoryProgress (uuid, storyId, chapterId, scrollPercentage)
         SELECT :uuid, stories.storyId,
                (
                    SELECT chapters.chapterId
                    FROM chapters
                    WHERE chapters.storyId = stories.storyId
                      AND chapters.status = "published"
                    ORDER BY chapters.chapterNum, chapters.chapterId
                    LIMIT 1
                ),
                0
         FROM stories
         WHERE stories.storyId = :storyId
           AND stories.status = "published"
         ON DUPLICATE KEY UPDATE
             chapterId = COALESCE(StoryProgress.chapterId, VALUES(chapterId)),
             scrollPercentage = COALESCE(StoryProgress.scrollPercentage, VALUES(scrollPercentage))'
    );
    $insertStatement->bindValue(':uuid', $userUuid, PDO::PARAM_STR);
    $insertStatement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $insertStatement->execute();

    $statement = $database->prepare(
        'SELECT chapterId, scrollPercentage FROM StoryProgress WHERE uuid = :uuid AND storyId = :storyId LIMIT 1'
    );
    $statement->bindValue(':uuid', $userUuid, PDO::PARAM_STR);
    $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $statement->execute();
    $progress = $statement->fetch();
    if ($progress === false) {
        throw new RuntimeException('Unable to initialize story progress');
    }

    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
        'chapterId' => $progress['chapterId'] !== null ? (int)$progress['chapterId'] : null,
        'scrollPercentage' => $progress['scrollPercentage'] !== null ? (int)$progress['scrollPercentage'] : null,
    ]);
} catch (Throwable $exception) {
    error_log('Get progress error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to load progress']);
}
