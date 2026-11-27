<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/StoryCoverStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function deleteStoryResponse(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'DELETE') {
    header('Allow: DELETE');
    deleteStoryResponse(405, ['success' => false, 'error' => 'Method not allowed']);
}

requireCsrfToken();

$storyId = filter_var(
    $_GET['storyId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);
if ($storyId === false || $storyId === null) {
    deleteStoryResponse(400, ['success' => false, 'error' => 'Valid storyId is required']);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        deleteStoryResponse(401, ['success' => false, 'error' => 'Authentication required']);
    }

    $database->beginTransaction();
    $storyQuery = $database->prepare(
        'SELECT createdBy, coverUrl FROM stories WHERE storyId = :storyId FOR UPDATE'
    );
    $storyQuery->execute([':storyId' => $storyId]);
    $story = $storyQuery->fetch();
    if ($story === false) {
        $database->rollBack();
        deleteStoryResponse(404, ['success' => false, 'error' => 'Story not found']);
    }
    if ($story['createdBy'] !== $user['uuid']) {
        $database->rollBack();
        deleteStoryResponse(403, ['success' => false, 'error' => 'You cannot delete this story']);
    }

    // Older deployments have no foreign keys for these records, so remove
    // them explicitly before deleting the story and its chapters.
    foreach (['annotations', 'chapterRatings'] as $table) {
        $statement = $database->prepare(
            "DELETE FROM `$table` WHERE chapterId IN
             (SELECT chapterId FROM chapters WHERE storyId = :storyId)"
        );
        $statement->execute([':storyId' => $storyId]);
    }

    // Progress and report tables are installed by their features and may be
    // absent from an older database. The table names below are fixed here.
    $optionalTables = $database->query(
        "SELECT LOWER(TABLE_NAME) AS tableName
         FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = DATABASE()
           AND LOWER(TABLE_NAME) IN ('storyprogress', 'reports', 'readingvisitevents',
               'statisticsstoryreaders', 'statisticschapterreaders')"
    )->fetchAll(PDO::FETCH_COLUMN);
    if (in_array('storyprogress', $optionalTables, true)) {
        $database->prepare('DELETE FROM StoryProgress WHERE storyId = :storyId')
            ->execute([':storyId' => $storyId]);
    }
    if (in_array('reports', $optionalTables, true)) {
        $database->prepare('DELETE FROM reports WHERE storyId = :storyId')
            ->execute([':storyId' => $storyId]);
    }
    foreach (['readingVisitEvents', 'statisticsStoryReaders', 'statisticsChapterReaders'] as $table) {
        if (in_array(strtolower($table), $optionalTables, true)) {
            $database->prepare("DELETE FROM `{$table}` WHERE storyId = :storyId")
                ->execute([':storyId' => $storyId]);
        }
    }

    foreach (['bookmarks', 'comments', 'storyRatings', 'chapters'] as $table) {
        $statement = $database->prepare("DELETE FROM `$table` WHERE storyId = :storyId");
        $statement->execute([':storyId' => $storyId]);
    }

    // These two tables have ON DELETE CASCADE on current databases. Explicit
    // deletion also handles installations that have the tables without FKs.
    foreach (['storyCollaborators', 'storyGenres'] as $table) {
        $statement = $database->prepare("DELETE FROM `$table` WHERE storyId = :storyId");
        $statement->execute([':storyId' => $storyId]);
    }

    $database->prepare('DELETE FROM stories WHERE storyId = :storyId')
        ->execute([':storyId' => $storyId]);
    $database->commit();

    $coverPath = storedCoverPath($story['coverUrl']);
    if ($coverPath !== null && is_file($coverPath) && !@unlink($coverPath)) {
        error_log('Delete story: unable to remove cover file for story ' . $storyId);
    }

    deleteStoryResponse(200, ['success' => true, 'storyId' => $storyId]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log('Delete story error: ' . $exception->getMessage());
    deleteStoryResponse(500, ['success' => false, 'error' => 'Unable to delete story']);
}
