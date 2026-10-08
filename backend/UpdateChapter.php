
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

    // Identify the logged-in user.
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

    $chapterId = filter_var(
        $input['chapterId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    // Require the complete chapter state.
    if (
        !array_key_exists('chapterTitle', $input) ||
        !array_key_exists('chapterBody', $input) ||
        !array_key_exists('chapterStatus', $input) ||
        !is_string($input['chapterBody']) ||
        !is_string($input['chapterStatus']) ||
        (
            $input['chapterTitle'] !== null &&
            !is_string($input['chapterTitle'])
        )
    ) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid or incomplete chapter data',
        ]);
        exit;
    }

    $chapterTitle = trim((string)$input['chapterTitle']);
    $chapterBody = $input['chapterBody'];
    $chapterStatus = $input['chapterStatus'];

    if ($chapterId === false || $chapterId === null) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Valid chapter ID is required',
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

    // Sanitize chapter HTML before validation and storage.
    $chapterBody = sanitizeStoryHtml($chapterBody);

    // Published chapters must contain meaningful content.
    if ($chapterStatus === 'published') {
        $plainText = trim(
            html_entity_decode(
                strip_tags($chapterBody),
                ENT_QUOTES | ENT_HTML5,
                'UTF-8'
            )
        );

        if ($chapterTitle === '' || $plainText === '') {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'error' => 'Published chapters require a title and body',
            ]);
            exit;
        }
    }

    // Find the chapter and its parent story's owner.
    $statement = $database->prepare(
        'SELECT c.chapterId, c.storyId, c.chapterNum,
                s.createdBy
         FROM chapters c
         INNER JOIN stories s ON c.storyId = s.storyId
         WHERE c.chapterId = :chapterId'
    );

    $statement->execute([
        ':chapterId' => $chapterId,
    ]);

    $chapter = $statement->fetch();

    if (!$chapter) {
        http_response_code(404);
        echo json_encode([
            'success' => false,
            'error' => 'Chapter not found',
        ]);
        exit;
    }

    // Only the story's author can update its chapters.
    if ($chapter['createdBy'] !== $user['uuid']) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to update this chapter',
        ]);
        exit;
    }

    // Update the existing chapter.
    $statement = $database->prepare(
        'UPDATE chapters
         SET chapterTitle = :chapterTitle,
             chapterBody = :chapterBody,
             status = :status
         WHERE chapterId = :chapterId'
    );

    $statement->execute([
        ':chapterTitle' => $chapterTitle !== '' ? $chapterTitle : null,
        ':chapterBody' => $chapterBody,
        ':status' => $chapterStatus,
        ':chapterId' => $chapterId,
    ]);

    // Return the updated chapter state.
    echo json_encode([
        'success' => true,
        'chapter' => [
            'chapterId' => (int)$chapter['chapterId'],
            'storyId' => (int)$chapter['storyId'],
            'chapterNum' => (int)$chapter['chapterNum'],
            'chapterTitle' => $chapterTitle !== '' ? $chapterTitle : null,
            'chapterBody' => $chapterBody,
            'status' => $chapterStatus,
        ],
    ]);

} catch (Throwable $exception) {
    error_log('Update chapter error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to update chapter',
    ]);
}
