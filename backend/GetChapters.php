<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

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

    // Identify the logged-in user using the existing session cookie.
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);

        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    // Make sure the requested story actually exists.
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

    // For now, only the author who created the story can access
    // its chapters through the editor endpoint.
    //
    // When collaboration is implemented, this check can be expanded
    // to allow authorized collaborators as well.
    if ($story['createdBy'] !== $user['uuid']) {
        http_response_code(403);

        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to access chapters for this story',
        ]);
        exit;
    }

    // Retrieve every chapter for the story, including drafts.
    $statement = $database->prepare(
        'SELECT chapterId, storyId, chapterNum, chapterTitle, chapterBody, status
         FROM chapters
         WHERE storyId = :storyId
         ORDER BY chapterNum ASC, chapterId ASC'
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