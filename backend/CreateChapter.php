<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/htmlSanitize.php';

header('Content-Type: application/json');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed',
    ]);
    exit;
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();

    // Identify the logged-in user from the session cookie.
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    // Read JSON request body.
    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid JSON request body',
        ]);
        exit;
    }

    $storyId = filter_var(
        $input['storyId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    $chapterTitle = trim((string)($input['chapterTitle'] ?? ''));
    $chapterBody = (string)($input['chapterBody'] ?? '');

    // Validate story ID.
    if ($storyId === false || $storyId === null) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Valid story ID is required',
        ]);
        exit;
    }

    // Find the story and its owner.
    $statement = $database->prepare(
        'SELECT storyId, createdBy
         FROM stories
         WHERE storyId = :storyId'
    );

    $statement->execute([
        ':storyId' => $storyId,
    ]);

    $story = $statement->fetch();

    if (!$story) {
        http_response_code(404);
        echo json_encode([
            'success' => false,
            'error' => 'Story not found',
        ]);
        exit;
    }

    // Only the story's author may add chapters.
    if ($story['createdBy'] !== $user['uuid']) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to add chapters to this story',
        ]);
        exit;
    }

    // Sanitize chapter HTML before storing it.
    $chapterBody = sanitizeStoryHtml($chapterBody);

    $database->beginTransaction();

    try {
        // Determine the next chapter number for this story.
        $statement = $database->prepare(
            'SELECT COALESCE(MAX(chapterNum), 0) + 1 AS nextChapterNum
             FROM chapters
             WHERE storyId = :storyId'
        );

        $statement->execute([
            ':storyId' => $storyId,
        ]);

        $nextChapterNum = (int)$statement->fetchColumn();

        // Create the new chapter in draft status.
        $statement = $database->prepare(
            'INSERT INTO chapters
                (storyId, chapterNum, chapterTitle, chapterBody, status)
             VALUES
                (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
        );

        $statement->execute([
            ':storyId' => $storyId,
            ':chapterNum' => $nextChapterNum,
            ':chapterTitle' => $chapterTitle !== '' ? $chapterTitle : null,
            ':chapterBody' => $chapterBody,
            ':status' => 'draft',
        ]);

        $chapterId = (int)$database->lastInsertId();

        $database->commit();

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'chapter' => [
                'chapterId' => $chapterId,
                'storyId' => $storyId,
                'chapterNum' => $nextChapterNum,
                'chapterTitle' => $chapterTitle !== '' ? $chapterTitle : null,
                'chapterBody' => $chapterBody,
                'status' => 'draft',
            ],
        ]);
    } catch (Throwable $exception) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }

        throw $exception;
    }
} catch (Throwable $exception) {
    error_log('Create chapter error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to create chapter',
    ]);
}
