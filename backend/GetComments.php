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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    fail(405, 'Method not allowed');
}

$storyId = filter_var(
    $_GET['storyId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);
if ($storyId === false || $storyId === null) {
    fail(400, 'Valid storyId is required');
}

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        fail(401, 'Authentication required');
    }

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
        'SELECT c.commentId, c.storyId, u.username, c.commentText, c.createdAt,
                CASE WHEN c.userUuid = :viewerComment OR s.createdBy = :viewerStory THEN 1 ELSE 0 END AS canDelete
         FROM comments c
         JOIN users u ON u.uuid = c.userUuid
         JOIN stories s ON s.storyId = c.storyId
         WHERE c.storyId = :storyId
         ORDER BY c.createdAt DESC, c.commentId DESC'
    );
    $statement->execute([
        ':storyId' => $storyId,
        ':viewerComment' => $user['uuid'],
        ':viewerStory' => $user['uuid'],
    ]);

    $comments = array_map(
        static fn(array $row): array => [
            'commentId' => (int)$row['commentId'],
            'storyId' => (int)$row['storyId'],
            'username' => $row['username'],
            'commentText' => $row['commentText'],
            'createdAt' => $row['createdAt'],
            'canDelete' => (bool)$row['canDelete'],
        ],
        $statement->fetchAll()
    );

    echo json_encode(['success' => true, 'comments' => $comments]);
} catch (Throwable $exception) {
    error_log('Get comments error: ' . $exception->getMessage());
    fail(500, 'Unable to load comments');
}