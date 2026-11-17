<?php
declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

const MAX_ANNOTATION_LENGTH = 2000;
const MAX_CHAPTER_POSITION = 10000000;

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

    $chapterId = filter_var($input['chapterId'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $startPosition = filter_var($input['startPosition'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 0, 'max_range' => MAX_CHAPTER_POSITION]]);
    $endPosition = filter_var($input['endPosition'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => MAX_CHAPTER_POSITION]]);
    $comment = is_string($input['comment'] ?? null) ? trim($input['comment']) : '';

    if ($chapterId === false || $chapterId === null) {
        fail(400, 'Chapter ID is required');
    }
    if ($startPosition === false || $startPosition === null || $endPosition === false || $endPosition === null || $endPosition <= $startPosition) {
        fail(400, 'A valid selected passage is required');
    }
    if ($comment === '') {
        fail(400, 'Annotation cannot be empty');
    }
    if (mb_strlen($comment, 'UTF-8') > MAX_ANNOTATION_LENGTH) {
        fail(400, 'Annotation must be ' . MAX_ANNOTATION_LENGTH . ' characters or fewer');
    }

    // Only published chapters of published stories can be annotated.
    $statement = $database->prepare(
        "SELECT chapters.chapterId
         FROM chapters
         INNER JOIN stories ON stories.storyId = chapters.storyId
         WHERE chapters.chapterId = :chapterId
           AND chapters.status = 'published'
           AND stories.status = 'published'
         LIMIT 1"
    );
    $statement->execute([':chapterId' => $chapterId]);
    if (!$statement->fetch()) {
        fail(404, 'Chapter not found');
    }

    $database->exec(
        'CREATE TABLE IF NOT EXISTS annotations (
            annotationId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            chapterId INT NOT NULL,
            userUuid CHAR(36) NOT NULL,
            startPosition INT NOT NULL,
            endPosition INT NOT NULL,
            annotationText TEXT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX annotations_chapter_id_idx (chapterId)
        ) ENGINE=InnoDB'
    );

    $statement = $database->prepare(
        'INSERT INTO annotations (chapterId, userUuid, startPosition, endPosition, annotationText)
         VALUES (:chapterId, :userUuid, :startPosition, :endPosition, :annotationText)'
    );
    $statement->execute([
        ':chapterId' => $chapterId,
        ':userUuid' => $user['uuid'],
        ':startPosition' => $startPosition,
        ':endPosition' => $endPosition,
        ':annotationText' => $comment,
    ]);

    $annotationId = (int)$database->lastInsertId();

    $statement = $database->prepare('SELECT createdAt FROM annotations WHERE annotationId = :annotationId');
    $statement->execute([':annotationId' => $annotationId]);
    $createdAt = $statement->fetchColumn();

    http_response_code(201);
    echo json_encode([
        'success' => true,
        'annotation' => [
            'annotationId' => $annotationId,
            'chapterId' => $chapterId,
            'startPosition' => $startPosition,
            'endPosition' => $endPosition,
            'comment' => $comment,
            'username' => $user['username'],
            'createdAt' => $createdAt === false ? null : $createdAt,
            'canDelete' => true,
        ],
    ]);
} catch (Throwable $exception) {
    error_log('Create annotation error: ' . $exception->getMessage());
    fail(500, 'Unable to post annotation');
}