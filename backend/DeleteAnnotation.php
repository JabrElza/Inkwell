<?php

/*
 * Annotation Deletion Endpoint
 *
 * Handles permanent deletion of annotations attached to passages
 * within published story chapters.
 *
 * Authorization:
 * - Annotation authors can delete annotations they created.
 * - Story authors can delete annotations on their own stories,
 *   including annotations submitted by other users.
 * - Other users cannot delete annotations they do not own.
 *
 * Request handling:
 * - Accepts an authenticated POST request containing annotationId.
 * - Validates the annotation identifier.
 * - Checks the user's authorization before deleting the record.
 * - Returns an error response if deletion is not permitted.
 *
 * After a successful deletion, the annotation is removed from the
 * chapter's annotation list. The frontend updates the displayed
 * annotations and passage highlights without requiring a refresh.
 *
 * Review-priority calculations based on existing annotations
 * should reflect the updated annotation data after deletion.
 */

declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

function deleteAnnotationFail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    deleteAnnotationFail(405, 'Method not allowed');
}

requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        deleteAnnotationFail(401, 'Authentication required');
    }

    $input = json_decode(file_get_contents('php://input'), true);
    $annotationId = is_array($input)
        ? filter_var($input['annotationId'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]])
        : false;
    if ($annotationId === false || $annotationId === null) {
        deleteAnnotationFail(400, 'Valid annotationId is required');
    }

    // Enforce permission in the DELETE itself: annotation author or story owner.
    $statement = $database->prepare(
        'DELETE a FROM annotations a
         INNER JOIN chapters ch ON ch.chapterId = a.chapterId
         INNER JOIN stories s ON s.storyId = ch.storyId
         WHERE a.annotationId = :annotationId
           AND (a.userUuid = :annotationOwner OR s.createdBy = :storyOwner)'
    );
    $statement->execute([
        ':annotationId' => $annotationId,
        ':annotationOwner' => $user['uuid'],
        ':storyOwner' => $user['uuid'],
    ]);
    if ($statement->rowCount() !== 1) {
        deleteAnnotationFail(404, 'Annotation not found or permission denied');
    }

    // Review priority is computed from current annotations/comments; no stored count to update.
    echo json_encode(['success' => true]);
} catch (Throwable $exception) {
    error_log('Delete annotation error: ' . $exception->getMessage());
    deleteAnnotationFail(500, 'Unable to delete annotation');
}
