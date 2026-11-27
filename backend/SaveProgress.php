<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/LibraryStorage.php';
require_once __DIR__ . '/StatisticsStorage.php';
require_once __DIR__ . '/Response.php';

header('Content-Type: application/json; charset=utf-8');
sendNoCacheHeaders();

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

requireCsrfToken();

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

    $allowedFields = ['storyId', 'chapterId', 'scrollPercentage'];
    if (array_diff(array_keys($_POST), $allowedFields) !== [] || $_GET !== []) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Unexpected request parameter']);
        exit;
    }

    // Parse form data
    $storyId = filter_var(
        $_POST['storyId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    $chapterId = filter_var(
        $_POST['chapterId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    $scrollPercentageInput = $_POST['scrollPercentage'] ?? null;

    if ($storyId === false || $storyId === null) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Valid storyId is required']);
        exit;
    }

    if ($chapterId === false || $chapterId === null) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'Valid chapterId is required']);
        exit;
    }

    if (
        (!is_string($scrollPercentageInput) && !is_int($scrollPercentageInput) && !is_float($scrollPercentageInput))
        || !is_numeric($scrollPercentageInput)
        || !is_finite((float)$scrollPercentageInput)
        || (float)$scrollPercentageInput < 0
        || (float)$scrollPercentageInput > 100
    ) {
        http_response_code(400);
        echo json_encode(['success' => false, 'error' => 'scrollPercentage must be between 0 and 100']);
        exit;
    }
    $rawScrollPercentage = (float)$scrollPercentageInput;
    $scrollPercentage = $rawScrollPercentage === 100.0
        ? 100
        : min(99, (int)round($rawScrollPercentage));

    // Check if the story exists
    $storyCheck = $database->prepare(
        'SELECT storyId, status FROM stories WHERE storyId = :storyId LIMIT 1'
    );
    $storyCheck->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $storyCheck->execute();

    $story = $storyCheck->fetch();
    if ($story === false) {
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'Story not found']);
        exit;
    }

    // Check if the chapter exists and belongs to the story
    $chapterCheck = $database->prepare(
        "SELECT chapterId
         FROM chapters
         WHERE chapterId = :chapterId
           AND storyId = :storyId
           AND status = 'published'
         LIMIT 1"
    );
    $chapterCheck->bindValue(':chapterId', $chapterId, PDO::PARAM_INT);
    $chapterCheck->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $chapterCheck->execute();

    if ($chapterCheck->fetch() === false) {
        http_response_code(404);
        echo json_encode(['success' => false, 'error' => 'Chapter not found']);
        exit;
    }

    ensureLibraryTables($database);
    ensureStatisticsTables($database);

    $database->beginTransaction();
    try {
        $statement = $database->prepare(
            'INSERT INTO StoryProgress (uuid, storyId, chapterId, scrollPercentage)
             VALUES (:uuid, :storyId, :chapterId, :scrollPercentage)
             ON DUPLICATE KEY UPDATE
                 chapterId = VALUES(chapterId),
                 scrollPercentage = VALUES(scrollPercentage)'
        );
        $statement->bindValue(':uuid', $userUuid, PDO::PARAM_STR);
        $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
        $statement->bindValue(':chapterId', $chapterId, PDO::PARAM_INT);
        $statement->bindValue(':scrollPercentage', $scrollPercentage, PDO::PARAM_INT);
        $statement->execute();

        // Retain the raw threshold: rounding 89.9 to 90 must not finish a chapter.
        saveStatisticsChapterProgress($database, $userUuid, $storyId, $chapterId, $rawScrollPercentage);

        if ($rawScrollPercentage >= 90.0 && $story['status'] === 'published') {
            $finalChapter = $database->prepare(
                "SELECT chapterId
                 FROM chapters
                 WHERE storyId = :storyId AND status = 'published'
                 ORDER BY chapterNum DESC, chapterId DESC
                 LIMIT 1"
            );
            $finalChapter->execute([':storyId' => $storyId]);
            if ((int)$finalChapter->fetchColumn() === $chapterId) {
                recordLibraryCompletion($database, $userUuid, $storyId);
            }
        }

        $database->commit();
    } catch (Throwable $exception) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }
        throw $exception;
    }

    echo json_encode(['success' => true]);
} catch (Throwable $exception) {
    error_log('Save progress error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to save progress']);
}
