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

    // Determine which user is making the request from their session cookie.
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    // Read JSON sent by the frontend.
    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid JSON request body',
        ]);
        exit;
    }

    $storyTitle = trim((string)($input['storyTitle'] ?? ''));
    $genre = $input['genre'] ?? null;
    $chapterTitle = trim((string)($input['chapterTitle'] ?? ''));
    $chapterBody = (string)($input['chapterBody'] ?? '');

    $storyStatus = (string)($input['storyStatus'] ?? 'draft');
    $chapterStatus = (string)($input['chapterStatus'] ?? 'draft');

    // Validate required fields.
    if ($storyTitle === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story title is required',
        ]);
        exit;
    }

    if ($genre !== null && (!is_string($genre) || trim($genre) === '' || strlen(trim($genre)) > 50)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story genre',
        ]);
        exit;
    }
    $genre = $genre === null ? null : trim($genre);

    if ($chapterBody === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Chapter body is required',
        ]);
        exit;
    }

    if (!in_array($storyStatus, ['draft', 'published'], true)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story status',
        ]);
        exit;
    }

    if (!in_array($chapterStatus, ['draft', 'published'], true)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid chapter status',
        ]);
        exit;
    }

    $chapterBody = sanitizeStoryHtml($chapterBody);

    $database->beginTransaction();

    try {
        // Create the story.
        $statement = $database->prepare(
            'INSERT INTO stories (createdBy, storyTitle, genre, status)
             VALUES (:createdBy, :storyTitle, :genre, :status)'
        );

        $statement->execute([
            ':createdBy' => $user['uuid'],
            ':storyTitle' => $storyTitle,
            ':genre' => $genre,
            ':status' => $storyStatus,
        ]);

        $storyId = (int)$database->lastInsertId();

        // Every new story begins with chapter 1.
        $statement = $database->prepare(
            'INSERT INTO chapters
                (storyId, chapterNum, chapterTitle, chapterBody, status)
             VALUES
                (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
        );

        $statement->execute([
            ':storyId' => $storyId,
            ':chapterNum' => 1,
            ':chapterTitle' => $chapterTitle !== '' ? $chapterTitle : null,
            ':chapterBody' => $chapterBody,
            ':status' => $chapterStatus,
        ]);

        $chapterId = (int)$database->lastInsertId();

        $database->commit();

        http_response_code(201);
        echo json_encode([
            'success' => true,
            'storyId' => $storyId,
            'chapterId' => $chapterId,
        ]);
    } catch (Throwable $exception) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }

        throw $exception;
    }
} catch (Throwable $exception) {
    error_log('Create story error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to create story',
    ]);
}
