<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

try {
    $database = getDatabaseConnection();
    $database->exec(
        'CREATE TABLE IF NOT EXISTS StoryProgress (
            uuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            chapterId INT NULL,
            scrollPercentage TINYINT UNSIGNED NULL,
            PRIMARY KEY (uuid, storyId),
            INDEX story_progress_story_idx (storyId)
        ) ENGINE=InnoDB'
    );
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    error_log('Sprint 4 initialization error: ' . $exception->getMessage());
    sendTextResponse(['success : false']);
}
