<?php

declare(strict_types=1);

require_once __DIR__ . '/LibraryStorage.php';

final class StatisticsError extends RuntimeException
{
    public function __construct(public readonly int $status, string $message)
    {
        parent::__construct($message);
    }
}

function statisticsId(mixed $value, string $name): int
{
    if ((!is_int($value) && !is_string($value))
        || !preg_match('/^[1-9][0-9]*$/D', (string)$value)
        || filter_var($value, FILTER_VALIDATE_INT, ['options' => ['max_range' => 2147483647]]) === false) {
        throw new StatisticsError(400, 'Valid ' . $name . ' is required');
    }
    return (int)$value;
}

/** The persisted start is global and immutable during normal application use. */
function ensureStatisticsTables(PDO $database): void
{
    $database->exec(
        'CREATE TABLE IF NOT EXISTS statisticsSettings (
            singleton TINYINT NOT NULL PRIMARY KEY,
            trackingStartedAt DATETIME NOT NULL
        ) ENGINE=InnoDB'
    );
    $configured = getenv('AHA_STATISTICS_TRACKING_STARTED_AT');
    if ($configured !== false && $configured !== '') {
        $start = DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s\Z', $configured, new DateTimeZone('UTC'));
        if ($start === false || $start->format('Y-m-d\TH:i:s\Z') !== $configured) {
            throw new RuntimeException('Invalid statistics tracking start configuration');
        }
    } else {
        $start = new DateTimeImmutable('now', new DateTimeZone('UTC'));
    }
    $statement = $database->prepare(
        'INSERT IGNORE INTO statisticsSettings (singleton, trackingStartedAt) VALUES (1, :start)'
    );
    $statement->execute([':start' => $start->format('Y-m-d H:i:s')]);

    $database->exec(
        "CREATE TABLE IF NOT EXISTS readingVisitEvents (
            userUuid CHAR(36) NOT NULL,
            eventId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            storyId INT NOT NULL,
            chapterId INT NOT NULL,
            entryType ENUM('story', 'chapter') NOT NULL,
            recordedAt DATETIME NOT NULL,
            PRIMARY KEY (userUuid, eventId),
            INDEX reading_events_story_idx (storyId)
        ) ENGINE=InnoDB"
    );
    $database->exec(
        'CREATE TABLE IF NOT EXISTS statisticsStoryReaders (
            storyId INT NOT NULL,
            userUuid CHAR(36) NOT NULL,
            views BIGINT UNSIGNED NOT NULL DEFAULT 0,
            PRIMARY KEY (storyId, userUuid)
        ) ENGINE=InnoDB'
    );
    $database->exec(
        'CREATE TABLE IF NOT EXISTS statisticsChapterReaders (
            storyId INT NOT NULL,
            chapterId INT NOT NULL,
            userUuid CHAR(36) NOT NULL,
            views BIGINT UNSIGNED NOT NULL DEFAULT 0,
            maxProgress DOUBLE NOT NULL DEFAULT 0,
            PRIMARY KEY (chapterId, userUuid),
            INDEX statistics_chapter_story_idx (storyId)
        ) ENGINE=InnoDB'
    );
    // Comments are created lazily elsewhere in the application as well.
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
    ensureLibraryTables($database);
}

function statisticsTrackingStart(PDO $database): string
{
    $value = $database->query('SELECT trackingStartedAt FROM statisticsSettings WHERE singleton = 1')->fetchColumn();
    if (!is_string($value)) {
        throw new RuntimeException('Missing statistics tracking start');
    }
    return $value;
}

function statisticsRate(int $finished, int $readers): ?float
{
    return $readers === 0 ? null : round($finished / $readers * 100, 2);
}

function statisticsOwnedStory(PDO $database, string $userUuid, int $storyId): array
{
    $statement = $database->prepare('SELECT storyId, storyTitle, createdBy FROM stories WHERE storyId = :storyId');
    $statement->execute([':storyId' => $storyId]);
    $story = $statement->fetch(PDO::FETCH_ASSOC);
    if ($story === false) {
        throw new StatisticsError(404, 'Story not found');
    }
    if ($story['createdBy'] !== $userUuid) {
        throw new StatisticsError(403, 'You do not have permission to view these statistics.');
    }
    return $story;
}

function statisticsChapterRows(PDO $database, int $storyId, string $ownerUuid, ?int $chapterId = null): array
{
    $filter = $chapterId === null ? '' : ' AND c.chapterId = :chapterId';
    $statement = $database->prepare(
        "SELECT c.chapterId, c.chapterNum, c.chapterTitle,
                COALESCE(SUM(r.views), 0) AS views,
                COUNT(r.userUuid) AS uniqueReaders,
                COALESCE(SUM(r.maxProgress >= 90), 0) AS completedReaders
         FROM chapters c
         LEFT JOIN statisticsChapterReaders r ON r.chapterId = c.chapterId
             AND r.storyId = c.storyId AND r.userUuid <> :owner AND r.views > 0
         WHERE c.storyId = :storyId AND c.status = 'published' {$filter}
         GROUP BY c.chapterId, c.chapterNum, c.chapterTitle
         ORDER BY c.chapterNum, c.chapterId"
    );
    $parameters = [':owner' => $ownerUuid, ':storyId' => $storyId];
    if ($chapterId !== null) {
        $parameters[':chapterId'] = $chapterId;
    }
    $statement->execute($parameters);
    return array_map(static function (array $row): array {
        $readers = (int)$row['uniqueReaders'];
        $finished = (int)$row['completedReaders'];
        return [
            'chapterId' => (int)$row['chapterId'],
            'chapterNum' => (int)$row['chapterNum'],
            'chapterTitle' => $row['chapterTitle'],
            'statistics' => [
                'views' => (int)$row['views'],
                'uniqueReaders' => $readers,
                'completedReaders' => $finished,
                'completionRate' => statisticsRate($finished, $readers),
            ],
        ];
    }, $statement->fetchAll(PDO::FETCH_ASSOC));
}

/** All queries share one read snapshot; independent aggregates avoid join multiplication. */
function getStoryStatistics(PDO $database, string $userUuid, int $storyId): array
{
    $database->beginTransaction();
    try {
        $story = statisticsOwnedStory($database, $userUuid, $storyId);
        $statement = $database->prepare(
            'SELECT COALESCE(SUM(r.views), 0) AS totalViews, COUNT(*) AS uniqueReaders,
                    COUNT(l.userUuid) AS completedReaders
             FROM statisticsStoryReaders r
             LEFT JOIN libraryCompletions l ON l.storyId = r.storyId AND l.userUuid = r.userUuid
             WHERE r.storyId = :storyId AND r.userUuid <> :owner AND r.views > 0'
        );
        $statement->execute([':storyId' => $storyId, ':owner' => $userUuid]);
        $activity = $statement->fetch(PDO::FETCH_ASSOC);
        $readers = (int)$activity['uniqueReaders'];
        $finished = (int)$activity['completedReaders'];
        $statement = $database->prepare('SELECT AVG(rating) AS averageRating, COUNT(*) AS ratingCount FROM storyRatings WHERE storyId = :storyId');
        $statement->execute([':storyId' => $storyId]);
        $rating = $statement->fetch(PDO::FETCH_ASSOC);
        $statement = $database->prepare('SELECT COUNT(*) FROM comments WHERE storyId = :storyId');
        $statement->execute([':storyId' => $storyId]);
        $result = [
            'success' => true,
            'story' => ['storyId' => $storyId, 'storyTitle' => $story['storyTitle']],
            'trackingStartedAt' => str_replace(' ', 'T', statisticsTrackingStart($database)) . 'Z',
            'statistics' => [
                'totalViews' => (int)$activity['totalViews'],
                'uniqueReaders' => $readers,
                'completedReaders' => $finished,
                'completionRate' => statisticsRate($finished, $readers),
                'averageRating' => $rating['averageRating'] === null ? null : round((float)$rating['averageRating'], 1),
                'ratingCount' => (int)$rating['ratingCount'],
                'commentCount' => (int)$statement->fetchColumn(),
            ],
            'chapters' => statisticsChapterRows($database, $storyId, $userUuid),
        ];
        $database->commit();
        return $result;
    } catch (Throwable $error) {
        $database->rollBack();
        throw $error;
    }
}

function getChapterStatistics(PDO $database, string $userUuid, int $chapterId): array
{
    $database->beginTransaction();
    try {
        $statement = $database->prepare("SELECT storyId FROM chapters WHERE chapterId = :chapterId AND status = 'published'");
        $statement->execute([':chapterId' => $chapterId]);
        $storyId = $statement->fetchColumn();
        if ($storyId === false) {
            throw new StatisticsError(404, 'Chapter not found');
        }
        statisticsOwnedStory($database, $userUuid, (int)$storyId);
        $row = statisticsChapterRows($database, (int)$storyId, $userUuid, $chapterId)[0];
        $metrics = $row['statistics'];
        unset($row['statistics']);
        $database->commit();
        return ['success' => true, 'storyId' => (int)$storyId, 'chapter' => $row, 'statistics' => $metrics];
    } catch (Throwable $error) {
        $database->rollBack();
        throw $error;
    }
}

function statisticsVisitInput(array $input): array
{
    $storyId = statisticsId($input['storyId'] ?? null, 'storyId');
    $chapterId = statisticsId($input['chapterId'] ?? null, 'chapterId');
    $eventId = $input['eventId'] ?? null;
    if (!is_string($eventId)
        || preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/Di', $eventId) !== 1) {
        throw new StatisticsError(400, 'Valid eventId is required');
    }
    $entryType = $input['entryType'] ?? null;
    if (!in_array($entryType, ['story', 'chapter'], true)) {
        throw new StatisticsError(400, 'entryType must be story or chapter');
    }
    return ['storyId' => $storyId, 'chapterId' => $chapterId, 'eventId' => strtolower($eventId), 'entryType' => $entryType];
}

function recordStatisticsVisit(PDO $database, string $userUuid, array $input): array
{
    $visit = statisticsVisitInput($input);
    $database->beginTransaction();
    try {
        // Serialize entries and publication changes for this story, not all readers globally.
        $statement = $database->prepare('SELECT createdBy, status FROM stories WHERE storyId = :storyId FOR UPDATE');
        $statement->execute([':storyId' => $visit['storyId']]);
        $story = $statement->fetch(PDO::FETCH_ASSOC);
        if ($story === false || $story['status'] !== 'published') {
            throw new StatisticsError(404, 'Story not found');
        }
        $statement = $database->prepare("SELECT chapterId FROM chapters WHERE chapterId = :chapterId AND storyId = :storyId AND status = 'published' FOR UPDATE");
        $statement->execute([':chapterId' => $visit['chapterId'], ':storyId' => $visit['storyId']]);
        if ($statement->fetchColumn() === false) {
            throw new StatisticsError(404, 'Chapter not found');
        }
        $now = gmdate('Y-m-d H:i:s');
        if ($story['createdBy'] === $userUuid || $now < statisticsTrackingStart($database)) {
            $database->commit();
            return ['success' => true, 'recorded' => false];
        }
        $statement = $database->prepare(
            'INSERT IGNORE INTO readingVisitEvents (userUuid, eventId, storyId, chapterId, entryType, recordedAt)
             VALUES (:userUuid, :eventId, :storyId, :chapterId, :entryType, :recordedAt)'
        );
        $statement->execute([':userUuid' => $userUuid, ':eventId' => $visit['eventId'],
            ':storyId' => $visit['storyId'], ':chapterId' => $visit['chapterId'],
            ':entryType' => $visit['entryType'], ':recordedAt' => $now]);
        if ($statement->rowCount() === 0) {
            $statement = $database->prepare('SELECT storyId, chapterId, entryType FROM readingVisitEvents WHERE userUuid = :userUuid AND eventId = :eventId FOR UPDATE');
            $statement->execute([':userUuid' => $userUuid, ':eventId' => $visit['eventId']]);
            $existing = $statement->fetch(PDO::FETCH_ASSOC);
            if ($existing === false || (int)$existing['storyId'] !== $visit['storyId']
                || (int)$existing['chapterId'] !== $visit['chapterId'] || $existing['entryType'] !== $visit['entryType']) {
                throw new StatisticsError(409, 'eventId has already been used for a different visit');
            }
            $database->commit();
            return ['success' => true, 'recorded' => false];
        }
        if ($visit['entryType'] === 'story') {
            $statement = $database->prepare(
                'INSERT INTO statisticsStoryReaders (storyId, userUuid, views) VALUES (:storyId, :userUuid, 1)
                 ON DUPLICATE KEY UPDATE views = views + 1'
            );
            $statement->execute([':storyId' => $visit['storyId'], ':userUuid' => $userUuid]);
        }
        $statement = $database->prepare(
            'INSERT INTO statisticsChapterReaders (storyId, chapterId, userUuid, views) VALUES (:storyId, :chapterId, :userUuid, 1)
             ON DUPLICATE KEY UPDATE views = views + 1'
        );
        $statement->execute([':storyId' => $visit['storyId'], ':chapterId' => $visit['chapterId'], ':userUuid' => $userUuid]);
        $database->commit();
        return ['success' => true, 'recorded' => true];
    } catch (Throwable $error) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }
        throw $error;
    }
}

/** Called inside the existing bookmark/completion transaction; never adds a view. */
function saveStatisticsChapterProgress(PDO $database, string $userUuid, int $storyId, int $chapterId, float $progress): void
{
    if (gmdate('Y-m-d H:i:s') < statisticsTrackingStart($database)) {
        return;
    }
    $statement = $database->prepare(
        "UPDATE statisticsChapterReaders r
         INNER JOIN stories s ON s.storyId = r.storyId
         SET r.maxProgress = GREATEST(r.maxProgress, :progress)
         WHERE r.storyId = :storyId AND r.chapterId = :chapterId AND r.userUuid = :userUuid
           AND r.views > 0 AND s.status = 'published' AND s.createdBy <> :owner"
    );
    $statement->execute([':progress' => $progress, ':storyId' => $storyId, ':chapterId' => $chapterId,
        ':userUuid' => $userUuid, ':owner' => $userUuid]);
}
