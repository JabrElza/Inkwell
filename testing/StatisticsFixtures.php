<?php

declare(strict_types=1);
require_once __DIR__ . '/../backend/StatisticsStorage.php';

function statisticsFixtureGuard(PDO $database): void
{
    $expected = getenv('AHA_STATISTICS_TEST_DATABASE');
    if (getenv('AHA_STATISTICS_TEST_MODE') !== '1' || !$expected
        || $database->query('SELECT DATABASE()')->fetchColumn() !== $expected) {
        throw new RuntimeException('Fixture reset requires test mode and an explicitly named test database');
    }
}

function statisticsFixtureAccounts(): array
{
    return [
        'author' => ['Statstest@gmail.com', 'StatTest', 'statspass'],
        'readerA' => ['stats.reader.a.127@example.com', 'StatsReaderA127', 'InkwellReaderA!127'],
        'readerB' => ['stats.reader.b@example.com', 'StatsReaderB127', 'StatsReaderB!127'],
        'seed1' => ['stats.seed.1@example.com', 'StatsSeed1127', 'StatsSeed1!127'],
        'seed2' => ['stats.seed.2@example.com', 'StatsSeed2127', 'StatsSeed2!127'],
        'seed3' => ['stats.seed.3@example.com', 'StatsSeed3127', 'StatsSeed3!127'],
        'seed4' => ['stats.seed.4@example.com', 'StatsSeed4127', 'StatsSeed4!127'],
    ];
}

/** Reuse verified dedicated identities without resetting passwords or sessions. */
function statisticsFixtureUser(PDO $database, string $role, array $account): string
{
    [$email, $username, $password] = $account;
    $statement = $database->prepare('SELECT uuid, email, username, password FROM users WHERE email = :email OR username = :username FOR UPDATE');
    $statement->execute([':email' => $email, ':username' => $username]);
    $existing = $statement->fetchAll(PDO::FETCH_ASSOC);
    if ($existing !== []) {
        if (count($existing) !== 1 || strcasecmp($existing[0]['email'], $email) !== 0
            || $existing[0]['username'] !== $username || !password_verify($password, $existing[0]['password'])) {
            throw new RuntimeException('Fixture account collision: ' . $role);
        }
        return $existing[0]['uuid'];
    }
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 15) | 64);
    $bytes[8] = chr((ord($bytes[8]) & 63) | 128);
    $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    $database->prepare('INSERT INTO users (uuid, email, username, password, firstName, lastName) VALUES (?, ?, ?, ?, ?, ?)')
        ->execute([$uuid, $email, $username, password_hash($password, PASSWORD_DEFAULT), 'Statistics', $role]);
    $database->prepare('INSERT INTO profiles (uuid, description) VALUES (?, ?)')
        ->execute([$uuid, 'Dedicated statistics test account.']);
    return $uuid;
}

/** Reserved resources are reusable only if this tool previously registered them. */
function statisticsFixtureClaim(PDO $database, string $type, int $id, string $identity, bool $exists): void
{
    $statement = $database->prepare('SELECT identityHash FROM statisticsFixtureResources WHERE resourceType = ? AND resourceId = ? FOR UPDATE');
    $statement->execute([$type, $id]);
    $saved = $statement->fetchColumn();
    $hash = hash('sha256', $identity);
    if (($exists && $saved !== $hash) || ($saved !== false && $saved !== $hash)) {
        throw new RuntimeException('Reserved ' . $type . ' ID collision: ' . $id);
    }
    $database->prepare('INSERT INTO statisticsFixtureResources (resourceType, resourceId, identityHash) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE identityHash = VALUES(identityHash)')
        ->execute([$type, $id, $hash]);
}

function resetStatisticsFixtures(PDO $database): array
{
    statisticsFixtureGuard($database);
    ensureStatisticsTables($database);
    if (statisticsTrackingStart($database) !== '2026-11-25 00:00:00') {
        throw new RuntimeException('Fixture database must be initialized with tracking start 2026-11-25T00:00:00Z; existing global configuration will not be changed');
    }
    $database->exec(
        "CREATE TABLE IF NOT EXISTS statisticsFixtureResources (
            resourceType VARCHAR(16) NOT NULL,
            resourceId INT NOT NULL,
            identityHash CHAR(64) NOT NULL,
            PRIMARY KEY (resourceType, resourceId)
        ) ENGINE=InnoDB"
    );
    $database->exec(
        'CREATE TABLE IF NOT EXISTS StoryProgress (
            uuid CHAR(36) NOT NULL, storyId INT NOT NULL, chapterId INT NULL,
            scrollPercentage TINYINT UNSIGNED NULL,
            PRIMARY KEY (uuid, storyId), INDEX story_progress_story_idx (storyId)
        ) ENGINE=InnoDB'
    );
    $database->exec(
        'CREATE TABLE IF NOT EXISTS annotations (
            annotationId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            chapterId INT NOT NULL, userUuid CHAR(36) NOT NULL,
            startPosition INT NOT NULL, endPosition INT NOT NULL, annotationText TEXT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX annotations_chapter_id_idx (chapterId)
        ) ENGINE=InnoDB'
    );
    $database->beginTransaction();
    try {
        $users = [];
        foreach (statisticsFixtureAccounts() as $role => $account) {
            $users[$role] = statisticsFixtureUser($database, $role, $account);
            if ($role !== 'author') {
                $owned = $database->prepare('SELECT 1 FROM stories WHERE createdBy = ? LIMIT 1');
                $owned->execute([$users[$role]]);
                if ($owned->fetchColumn() !== false) {
                    throw new RuntimeException('Dedicated reader must not own stories: ' . $role);
                }
            }
        }
        $stories = [12701 => 'Statistics Test Story', 12702 => 'New Statistics Test Story', 12703 => 'Statistics Story Without Chapters'];
        $chapters = [127011 => [12701, 1, 'Chapter 1', 'published'], 127012 => [12701, 2, 'Chapter 2', 'published'],
            127013 => [12701, 3, 'Draft Chapter', 'draft'], 127021 => [12702, 1, 'Chapter 1', 'published']];
        foreach (['stories' => ['storyId', 12799], 'chapters' => ['chapterId', 127999]] as $table => [$column, $id]) {
            if ($database->query("SELECT 1 FROM {$table} WHERE {$column} = {$id}")->fetchColumn() !== false) {
                throw new RuntimeException('Reserved nonexistent ID already exists: ' . $id);
            }
        }
        foreach ($stories as $id => $title) {
            $statement = $database->prepare('SELECT createdBy, storyTitle FROM stories WHERE storyId = ? FOR UPDATE');
            $statement->execute([$id]);
            $existing = $statement->fetch(PDO::FETCH_ASSOC);
            if ($existing !== false && ($existing['createdBy'] !== $users['author'] || $existing['storyTitle'] !== $title)) {
                throw new RuntimeException('Reserved story ID collision: ' . $id);
            }
            statisticsFixtureClaim($database, 'story', $id, $users['author'] . ':' . $title, $existing !== false);
            $database->prepare("INSERT INTO stories (storyId, createdBy, storyTitle, description, status) VALUES (?, ?, ?, ?, 'published') ON DUPLICATE KEY UPDATE status = 'published'")
                ->execute([$id, $users['author'], $title, 'Dedicated #128 statistics fixture.']);
        }
        // Refuse to remove or silently adopt someone else's chapter under a reserved story.
        $existingChapterIds = $database->query('SELECT chapterId FROM chapters WHERE storyId IN (12701,12702,12703)')->fetchAll(PDO::FETCH_COLUMN);
        foreach ($existingChapterIds as $id) {
            if (!isset($chapters[(int)$id])) {
                throw new RuntimeException('Unexpected chapter in fixture story: ' . $id);
            }
        }
        foreach ($chapters as $id => [$storyId, $num, $title, $status]) {
            $statement = $database->prepare('SELECT storyId, chapterTitle FROM chapters WHERE chapterId = ? FOR UPDATE');
            $statement->execute([$id]);
            $existing = $statement->fetch(PDO::FETCH_ASSOC);
            if ($existing !== false && ((int)$existing['storyId'] !== $storyId || $existing['chapterTitle'] !== $title)) {
                throw new RuntimeException('Reserved chapter ID collision: ' . $id);
            }
            statisticsFixtureClaim($database, 'chapter', $id, $storyId . ':' . $title, $existing !== false);
            $content = str_repeat('<p>Statistics fixture passage. A traveler records the changing seasons beside a quiet river. This content is reserved for statistics tests.</p>', 80);
            $database->prepare('INSERT INTO chapters (chapterId, storyId, chapterNum, chapterTitle, chapterBody, status) VALUES (?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE chapterNum = VALUES(chapterNum), chapterBody = VALUES(chapterBody), status = VALUES(status)')
                ->execute([$id, $storyId, $num, $title, $content, $status]);
        }
        $tables = $database->query('SELECT LOWER(TABLE_NAME) FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
        foreach (['readingVisitEvents', 'statisticsStoryReaders', 'statisticsChapterReaders', 'StoryProgress',
            'libraryCompletions', 'storyRatings', 'comments', 'bookmarks', 'storyCollaborators'] as $table) {
            if (in_array(strtolower($table), $tables, true)) {
                $database->exec("DELETE FROM `{$table}` WHERE storyId IN (12701,12702,12703)");
            }
        }
        $database->exec('DELETE FROM annotations WHERE chapterId IN (127011,127012,127013,127021)');
        foreach ([1 => [3, 3, 100], 2 => [3, 2, 95], 3 => [2, 2, 90], 4 => [2, 1, 20]] as $i => [$views, $chapterViews, $max]) {
            $uuid = $users['seed' . $i];
            $database->prepare('INSERT INTO statisticsStoryReaders (storyId, userUuid, views) VALUES (12701, ?, ?)')->execute([$uuid, $views]);
            $database->prepare('INSERT INTO statisticsChapterReaders (storyId, chapterId, userUuid, views, maxProgress) VALUES (12701, 127011, ?, ?, ?)')->execute([$uuid, $chapterViews, $max]);
            if ($i <= 2) {
                $database->prepare('INSERT INTO statisticsChapterReaders (storyId, chapterId, userUuid, views, maxProgress) VALUES (12701, 127012, ?, 2, ?)')->execute([$uuid, $max]);
                recordLibraryCompletion($database, $uuid, 12701);
                $database->prepare('INSERT INTO storyRatings (storyId, userId, rating) VALUES (12701, ?, ?)')->execute([$uuid, $i === 1 ? 4 : 5]);
                $database->prepare('INSERT INTO comments (storyId, userUuid, commentText) VALUES (12701, ?, ?)')->execute([$uuid, $i === 1 ? 'Statistics fixture comment one.' : 'Statistics fixture comment two.']);
            }
        }
        $database->prepare('INSERT INTO annotations (chapterId, userUuid, startPosition, endPosition, annotationText) VALUES (127011, ?, 0, 10, ?)')->execute([$users['seed1'], 'Statistics fixture annotation.']);
        $database->prepare('INSERT INTO storyCollaborators (storyId, userUuid) VALUES (12701, ?)')->execute([$users['seed4']]);
        $database->commit();
    } catch (Throwable $error) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }
        throw $error;
    }
    $active = getStoryStatistics($database, $users['author'], 12701);
    if ($active['statistics'] !== ['totalViews' => 10, 'uniqueReaders' => 4, 'completedReaders' => 2,
        'completionRate' => 50.0, 'averageRating' => 4.5, 'ratingCount' => 2, 'commentCount' => 2]
        || array_column($active['chapters'], 'chapterId') !== [127011, 127012]
        || $active['chapters'][0]['statistics'] !== ['views' => 8, 'uniqueReaders' => 4, 'completedReaders' => 3, 'completionRate' => 75.0]
        || $active['chapters'][1]['statistics'] !== ['views' => 4, 'uniqueReaders' => 2, 'completedReaders' => 2, 'completionRate' => 100.0]) {
        throw new RuntimeException('Fixture aggregate verification failed');
    }
    foreach ([12702, 12703] as $id) {
        $empty = getStoryStatistics($database, $users['author'], $id);
        if ($empty['statistics'] !== ['totalViews' => 0, 'uniqueReaders' => 0, 'completedReaders' => 0,
            'completionRate' => null, 'averageRating' => null, 'ratingCount' => 0, 'commentCount' => 0]) {
            throw new RuntimeException('Empty fixture verification failed');
        }
    }
    return ['success' => true, 'users' => $users, 'storyIds' => array_keys($stories),
        'chapterIds' => array_keys($chapters), 'baseline' => $active];
}
