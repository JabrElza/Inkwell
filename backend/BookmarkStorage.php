<?php

declare(strict_types=1);

/**
 * A user may bookmark a published story only once. This table follows the
 * existing project's convention of creating feature tables on first use.
 */
function ensureBookmarksTable(PDO $database): void
{
    $database->exec(
        'CREATE TABLE IF NOT EXISTS bookmarks (
            userUuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (userUuid, storyId),
            INDEX bookmarks_story_idx (storyId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );
}

function bookmarkResponse(int $status, bool $success, ?string $error = null): never
{
    http_response_code($status);
    $result = ['success' => $success];
    if ($error !== null) {
        $result['error'] = $error;
    }
    echo json_encode($result);
    exit;
}

function bookmarkStoryId(): int
{
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input) || !isset($input['storyId']) ||
        filter_var($input['storyId'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) === false) {
        bookmarkResponse(400, false, 'Valid storyId is required');
    }
    return (int) $input['storyId'];
}
