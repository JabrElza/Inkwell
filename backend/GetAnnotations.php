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

$chapterId = filter_var(
    $_GET['chapterId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);
if ($chapterId === false || $chapterId === null) {
    fail(400, 'Valid chapterId is required');
}

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        fail(401, 'Authentication required');
    }

    $statement = $database->prepare(
        "SELECT chapters.chapterId, stories.createdBy AS storyOwner
         FROM chapters
         INNER JOIN stories ON stories.storyId = chapters.storyId
         WHERE chapters.chapterId = :chapterId
           AND chapters.status = 'published'
           AND stories.status = 'published'
         LIMIT 1"
    );
    $statement->execute([':chapterId' => $chapterId]);
    $chapter = $statement->fetch(PDO::FETCH_ASSOC);
    if (!$chapter) {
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
        'SELECT a.annotationId, a.chapterId, a.startPosition, a.endPosition,
                a.annotationText, a.createdAt, a.userUuid, u.username
         FROM annotations a
         JOIN users u ON u.uuid = a.userUuid
         WHERE a.chapterId = :chapterId
         ORDER BY a.createdAt ASC, a.annotationId ASC'
    );
    $statement->execute([':chapterId' => $chapterId]);

    $canManageStory = $chapter['storyOwner'] === $user['uuid'];
    $annotations = array_map(
        static fn(array $row): array => [
            'annotationId' => (int)$row['annotationId'],
            'chapterId' => (int)$row['chapterId'],
            'startPosition' => (int)$row['startPosition'],
            'endPosition' => (int)$row['endPosition'],
            'comment' => $row['annotationText'],
            'username' => $row['username'],
            'createdAt' => $row['createdAt'],
            'canDelete' => $row['userUuid'] === $user['uuid'] || $canManageStory,
        ],
        $statement->fetchAll()
    );

    echo json_encode(['success' => true, 'annotations' => $annotations]);
} catch (Throwable $exception) {
    error_log('Get annotations error: ' . $exception->getMessage());
    fail(500, 'Unable to load annotations');
}