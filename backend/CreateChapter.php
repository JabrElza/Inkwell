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

    $storyId = (int)($input['storyId'] ?? 0);
    $chapterTitle = trim((string)($input['chapterTitle'] ?? ''));
    $chapterBody = trim((string)($input['chapterBody'] ?? ''));

    // Validate required information.
    if ($storyId <= 0) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story ID is required',
        ]);
        exit;
    }

    if ($chapterTitle === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Chapter title is required',
        ]);
        exit;
    }

    if ($chapterBody === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Chapter body is required',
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

    // For now, only the author who created the story may add chapters.
    // Collaborator authorization can be added here when that feature exists.
    if ($story['createdBy'] !== $user['uuid']) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to add chapters to this story',
        ]);
        exit;
    }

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

        // Create the new chapter.
        $statement = $database->prepare(
            'INSERT INTO chapters
                (storyId, chapterNum, chapterTitle, chapterBody, status)
             VALUES
                (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
        );

        $statement->execute([
            ':storyId' => $storyId,
            ':chapterNum' => $nextChapterNum,
            ':chapterTitle' => $chapterTitle,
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
                'chapterTitle' => $chapterTitle,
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