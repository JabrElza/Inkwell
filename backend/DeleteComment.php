<?php

/*
 * Comment Deletion
 *
 * This endpoint handles permanent deletion of story comments.
 *
 * Authorization:
 * - The original commenter may delete their own comment.
 * - The author of the story may delete comments on their story,
 *   including comments submitted by other users.
 * - Users without either permission cannot delete the comment.
 *
 * The endpoint validates the request, verifies the authenticated
 * user's permissions, and removes the authorized comment from
 * the database.
 *
 * Once deleted, the comment will no longer appear in the story's
 * comment list. Any review-priority calculations that depend on
 * existing comments should reflect the updated comment data.
 */

declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

function deleteCommentFail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    deleteCommentFail(405, 'Method not allowed');
}
requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        deleteCommentFail(401, 'Authentication required');
    }

    $input = json_decode(file_get_contents('php://input'), true);
    $commentId = is_array($input) ? filter_var($input['commentId'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : false;
    if ($commentId === false || $commentId === null) {
        deleteCommentFail(400, 'Valid commentId is required');
    }

    // Authorization is enforced in the DELETE query itself, not only in the UI.
    // A comment may be removed by its author or the owner of its story.
    $statement = $database->prepare(
        'DELETE c FROM comments c
         INNER JOIN stories s ON s.storyId = c.storyId
         WHERE c.commentId = :commentId
           AND (c.userUuid = :commentOwner OR s.createdBy = :storyOwner)'
    );
    $statement->execute([
        ':commentId' => $commentId,
        ':commentOwner' => $user['uuid'],
        ':storyOwner' => $user['uuid'],
    ]);
    if ($statement->rowCount() !== 1) {
        deleteCommentFail(404, 'Comment not found or permission denied');
    }

    echo json_encode(['success' => true]);
} catch (Throwable $exception) {
    error_log('Delete comment error: ' . $exception->getMessage());
    deleteCommentFail(500, 'Unable to delete comment');
}
