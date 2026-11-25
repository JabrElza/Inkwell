<?php

declare(strict_types=1);

function ensureLibraryTables(PDO $database): void
{
    $database->exec(
        'CREATE TABLE IF NOT EXISTS libraryCompletions (
            userUuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            completedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (userUuid, storyId),
            INDEX library_completions_story_idx (storyId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );
    $database->exec(
        'CREATE TABLE IF NOT EXISTS libraryAchievements (
            userUuid CHAR(36) NOT NULL,
            achievementCode VARCHAR(64) NOT NULL,
            awardedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (userUuid, achievementCode)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );
    $database->exec(
        "CREATE TABLE IF NOT EXISTS libraryVisibility (
            userUuid CHAR(36) NOT NULL PRIMARY KEY,
            visibility ENUM('public', 'private') NOT NULL DEFAULT 'public'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    );
}

function libraryResponse(int $status, array $data): never
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

function libraryJsonInput(): array
{
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'Invalid JSON request body',
        ]);
    }

    return $input;
}

function libraryStoryId(array $input): int
{
    $storyId = filter_var(
        $input['storyId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );
    if ($storyId === false || $storyId === null) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'Valid storyId is required',
        ]);
    }

    return (int)$storyId;
}

function normalizeLibraryVisibility(string $visibility): string
{
    if (!in_array($visibility, ['public', 'private'], true)) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'visibility must be public or private',
        ]);
    }

    return $visibility;
}

function recordLibraryCompletion(PDO $database, string $userUuid, int $storyId): array
{
    if (!$database->inTransaction()) {
        ensureLibraryTables($database);
    }

    $statement = $database->prepare(
        "SELECT storyId FROM stories
         WHERE storyId = :storyId AND status = 'published'
         LIMIT 1"
    );
    $statement->execute([':storyId' => $storyId]);
    if ($statement->fetch() === false) {
        libraryResponse(404, [
            'success' => false,
            'error' => 'Story not found',
        ]);
    }

    $ownsTransaction = !$database->inTransaction();
    if ($ownsTransaction) {
        $database->beginTransaction();
    }
    try {
        $statement = $database->prepare(
            'INSERT INTO libraryCompletions (userUuid, storyId)
             VALUES (:userUuid, :storyId)
             ON DUPLICATE KEY UPDATE userUuid = VALUES(userUuid)'
        );
        $statement->execute([
            ':userUuid' => $userUuid,
            ':storyId' => $storyId,
        ]);
        $wasAdded = $statement->rowCount() === 1;

        $statement = $database->prepare(
            'INSERT INTO libraryAchievements (userUuid, achievementCode)
             VALUES (:userUuid, :achievementCode)
             ON DUPLICATE KEY UPDATE userUuid = VALUES(userUuid)'
        );
        $statement->execute([
            ':userUuid' => $userUuid,
            ':achievementCode' => 'first_book_completed',
        ]);
        $achievementAwarded = $statement->rowCount() === 1;

        if ($ownsTransaction) {
            $database->commit();
        }
    } catch (Throwable $exception) {
        if ($ownsTransaction && $database->inTransaction()) {
            $database->rollBack();
        }
        throw $exception;
    }

    return [
        'success' => true,
        'storyId' => $storyId,
        'alreadyRecorded' => !$wasAdded,
        'achievementAwarded' => $achievementAwarded,
    ];
}

function updateLibraryVisibility(
    PDO $database,
    string $userUuid,
    string $visibility
): array {
    ensureLibraryTables($database);
    $visibility = normalizeLibraryVisibility($visibility);

    $statement = $database->prepare(
        'INSERT INTO libraryVisibility (userUuid, visibility)
         VALUES (:userUuid, :visibility)
         ON DUPLICATE KEY UPDATE visibility = :newVisibility'
    );
    $statement->execute([
        ':userUuid' => $userUuid,
        ':visibility' => $visibility,
        ':newVisibility' => $visibility,
    ]);

    return [
        'success' => true,
        'visibility' => $visibility,
    ];
}

function getLibrary(PDO $database, string $viewerUuid, ?string $libraryUsername): array
{
    ensureLibraryTables($database);
    if ($libraryUsername === null) {
        $statement = $database->prepare(
            'SELECT uuid, username FROM users WHERE uuid = :uuid LIMIT 1'
        );
        $statement->execute([':uuid' => $viewerUuid]);
    } else {
        $statement = $database->prepare(
            'SELECT uuid, username FROM users WHERE username = :username LIMIT 1'
        );
        $statement->execute([':username' => $libraryUsername]);
    }
    $libraryOwner = $statement->fetch();
    if ($libraryOwner === false) {
        libraryResponse(404, [
            'success' => false,
            'error' => 'Library owner not found',
        ]);
    }

    $statement = $database->prepare(
        'SELECT visibility FROM libraryVisibility WHERE userUuid = :userUuid LIMIT 1'
    );
    $statement->execute([':userUuid' => $libraryOwner['uuid']]);
    $visibility = $statement->fetchColumn();
    $visibility = $visibility === 'private' ? 'private' : 'public';
    $isOwner = $libraryOwner['uuid'] === $viewerUuid;

    if (!$isOwner && $visibility === 'private') {
        return [
            'success' => true,
            'visibility' => 'private',
            'completedBooks' => [],
            'achievements' => [],
        ];
    }

    $publishedOnly = $isOwner ? '' : "AND stories.status = 'published'";
    $statement = $database->prepare(
        "SELECT stories.storyId, stories.storyTitle,
                stories.status,
                users.username AS author,
                libraryCompletions.completedAt
         FROM libraryCompletions
         INNER JOIN stories ON stories.storyId = libraryCompletions.storyId
         INNER JOIN users ON users.uuid = stories.createdBy
         WHERE libraryCompletions.userUuid = :userUuid
           {$publishedOnly}
         ORDER BY libraryCompletions.completedAt DESC, stories.storyId DESC"
    );
    $statement->execute([':userUuid' => $libraryOwner['uuid']]);
    $completedBooks = array_map(
        static fn(array $row): array => [
            'storyId' => (int)$row['storyId'],
            'title' => $row['storyTitle'],
            'author' => $row['author'],
            'completedAt' => $row['completedAt'],
            'canOpen' => $row['status'] === 'published',
        ],
        $statement->fetchAll()
    );

    $achievementNames = [
        'first_book_completed' => 'First Book Completed',
    ];
    $statement = $database->prepare(
        'SELECT achievementCode
         FROM libraryAchievements
         WHERE userUuid = :userUuid
         ORDER BY awardedAt, achievementCode'
    );
    $statement->execute([':userUuid' => $libraryOwner['uuid']]);
    $achievements = array_values(array_map(
        static fn(string $code): array => [
            'id' => $code,
            'name' => $achievementNames[$code] ?? $code,
        ],
        $statement->fetchAll(PDO::FETCH_COLUMN)
    ));

    return [
        'success' => true,
        'visibility' => $visibility,
        'completedBooks' => $completedBooks,
        'achievements' => $achievements,
    ];
}
