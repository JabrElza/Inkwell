<?php
declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

function fail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fail(405, 'Method not allowed');
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        fail(401, 'Authentication required');
    }

    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        fail(400, 'Invalid JSON request body');
    }

    $storyId = (int)($input['storyId'] ?? 0);
    $commentText = trim((string)($input['commentText'] ?? ''));

    if ($storyId <= 0) {
        fail(400, 'Story ID is required');
    }
    if ($commentText === '') {
        fail(400, 'Comment cannot be empty');
    }
    if (mb_strlen($commentText) > 2000) {
        fail(400, 'Comment must be 2000 characters or fewer');
    }

    // Only published stories can be commented on.
    $statement = $database->prepare(
        "SELECT storyId FROM stories WHERE storyId = :storyId AND status = 'published'"
    );
    $statement->execute([':storyId' => $storyId]);
    if (!$statement->fetch()) {
        fail(404, 'Story not found');
    }

    $database->exec(
        'CREATE TABLE IF NOT EXISTS comments (
            commentId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            storyId INT NOT NULL,
            userUuid CHAR(36) NOT NULL,
            commentText TEXT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX comments_story_id_idx (storyId)
        ) ENGINE=InnoDB'
    );

    $statement = $database->prepare(
        'INSERT INTO comments (storyId, userUuid, commentText)
         VALUES (:storyId, :userUuid, :commentText)'
    );
    $statement->execute([
        ':storyId' => $storyId,
        ':userUuid' => $user['uuid'],
        ':commentText' => $commentText,
    ]);

    http_response_code(201);
    echo json_encode([
        'success' => true,
        'comment' => [
            'commentId' => (int)$database->lastInsertId(),
            'storyId' => $storyId,
            'username' => $user['username'],
            'commentText' => $commentText,
            'canDelete' => true,
        ],
    ]);
} catch (Throwable $exception) {
    error_log('Create comment error: ' . $exception->getMessage());
    fail(500, 'Unable to post comment');
}