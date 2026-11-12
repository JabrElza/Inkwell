<?php

declare(strict_types=1);

const REPORT_MAX_LENGTH = 1000;

/**
 * A user may report a published story, and each user has one report per story.
 * This table follows the existing project's convention of creating feature
 * tables on first use.
 */
function ensureReportsTable(PDO $database): void
{
    $database->exec(
        'CREATE TABLE IF NOT EXISTS reports (
            reportId INT NOT NULL AUTO_INCREMENT,
            userUuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            content TEXT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (reportId),
            UNIQUE KEY reports_user_story_unique (userUuid, storyId),
            INDEX reports_story_idx (storyId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );
}

function userHasReportedStory(PDO $database, string $userUuid, int $storyId): bool
{
    ensureReportsTable($database);
    $statement = $database->prepare(
        'SELECT 1 FROM reports WHERE userUuid = :userUuid AND storyId = :storyId LIMIT 1'
    );
    $statement->execute([':userUuid' => $userUuid, ':storyId' => $storyId]);
    return $statement->fetchColumn() !== false;
}
