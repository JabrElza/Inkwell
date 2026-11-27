<?php

declare(strict_types=1);

/** Supplemental database behavior checks beyond the 16 documented API scenarios. */
function runStatisticsEdgeTests(PDO $database): array
{
    $results = [];
    $run = static function (string $name, callable $test) use (&$results, $database): void {
        try {
            $fixture = resetStatisticsFixtures($database);
            $test($fixture);
            $results[] = ['test' => $name, 'passed' => true];
        } catch (Throwable $error) {
            $results[] = ['test' => $name, 'passed' => false, 'error' => $error->getMessage()];
        }
    };
    $run('concurrent retries and per-account event identity', static function (array $fixture) use ($database): void {
        $workers = [];
        $visit = ['storyId' => 12701, 'chapterId' => 127011, 'eventId' => '127abcde-0000-4000-8000-000000000099', 'entryType' => 'story'];
        for ($i = 0; $i < 6; $i++) {
            $uuid = $fixture['users'][$i < 4 ? 'readerA' : 'readerB'];
            $input = $visit;
            if ($i % 2 === 0) { $input['eventId'] = strtoupper($input['eventId']); }
            $process = proc_open([PHP_BINARY, __DIR__ . '/128.php', '--visit-worker', $uuid, json_encode($input)],
                [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            if (!is_resource($process)) { throw new RuntimeException('Unable to start retry worker'); }
            fclose($pipes[0]);
            $workers[] = [$process, $pipes];
        }
        $recorded = 0;
        foreach ($workers as [$process, $pipes]) {
            $text = stream_get_contents($pipes[1]); $error = stream_get_contents($pipes[2]);
            fclose($pipes[1]); fclose($pipes[2]);
            expectStatistics(proc_close($process), 0, 'Concurrent worker: ' . $error);
            $response = json_decode($text, true, 512, JSON_THROW_ON_ERROR);
            $recorded += $response['recorded'] ? 1 : 0;
        }
        expectStatistics($recorded, 2, 'One event per account, despite concurrent/case-varied retries');
        $s = getStoryStatistics($database, $fixture['users']['author'], 12701);
        expectStatistics($s['statistics']['totalViews'], 12, 'Atomic story counters');
        expectStatistics($s['statistics']['uniqueReaders'], 6, 'Distinct readers');
        expectStatistics($s['chapters'][0]['statistics']['views'], 10, 'Atomic chapter counters');
    });
    $run('failed chapter write rolls back event and story counter', static function (array $fixture) use ($database): void {
        $database->exec("CREATE TRIGGER statistics_test_fail_chapter BEFORE INSERT ON statisticsChapterReaders FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Injected chapter write failure'");
        try {
            $failed = false;
            try {
                recordStatisticsVisit($database, $fixture['users']['readerA'], ['storyId' => 12701, 'chapterId' => 127011,
                    'eventId' => '12700000-0000-4000-8000-000000000100', 'entryType' => 'story']);
            } catch (PDOException) { $failed = true; }
            expectStatistics($failed, true, 'Injected write failure reached storage');
            expectStatistics((int)$database->query('SELECT COUNT(*) FROM readingVisitEvents')->fetchColumn(), 0, 'Event rolled back');
            $s = getStoryStatistics($database, $fixture['users']['author'], 12701);
            expectStatistics($s['statistics']['totalViews'], 10, 'Story counter rolled back');
            expectStatistics($s['chapters'][0]['statistics']['views'], 8, 'Chapter counter unchanged');
        } finally {
            $database->exec('DROP TRIGGER statistics_test_fail_chapter');
        }
    });
    $run('completion population and nonfinal chapter progress', static function (array $fixture) use ($database): void {
        $reader = $fixture['users']['readerA']; $owner = $fixture['users']['author'];
        $database->prepare("INSERT INTO libraryCompletions (userUuid, storyId, completedAt) VALUES (?, 12701, '2020-01-01 00:00:00')")->execute([$reader]);
        expectStatistics(getStoryStatistics($database, $owner, 12701)['statistics']['completedReaders'], 2, 'Untracked historical completion excluded');
        recordStatisticsVisit($database, $reader, ['storyId' => 12701, 'chapterId' => 127011, 'eventId' => '12700000-0000-4000-8000-000000000101', 'entryType' => 'story']);
        expectStatistics(getStoryStatistics($database, $owner, 12701)['statistics']['completedReaders'], 3, 'Historical completion counted on joining tracked population');
        $other = $fixture['users']['readerB'];
        recordStatisticsVisit($database, $other, ['storyId' => 12701, 'chapterId' => 127011, 'eventId' => '12700000-0000-4000-8000-000000000102', 'entryType' => 'story']);
        $token = createSession($database, $other);
        requestStatistics('SaveProgress.php', $token, 'POST', ['storyId' => 12701, 'chapterId' => 127011, 'scrollPercentage' => 100], form: true);
        $s = getStoryStatistics($database, $owner, 12701);
        expectStatistics($s['statistics']['completedReaders'], 3, 'Nonfinal chapter does not finish the story');
        expectStatistics($s['chapters'][0]['statistics']['completedReaders'], 4, 'Nonfinal chapter completion retained');
    });
    $run('untracked progress and author feedback', static function (array $fixture) use ($database): void {
        $reader = createSession($database, $fixture['users']['readerA']);
        requestStatistics('SaveProgress.php', $reader, 'POST', ['storyId' => 12701, 'chapterId' => 127011, 'scrollPercentage' => 100], form: true);
        $s = getStoryStatistics($database, $fixture['users']['author'], 12701);
        expectStatistics($s['statistics']['uniqueReaders'], 4, 'Bookmark does not add a tracked story reader');
        expectStatistics($s['chapters'][0]['statistics']['completedReaders'], 3, 'Untracked progress excluded from completion population');
        $database->prepare('INSERT INTO comments (storyId, userUuid, commentText) VALUES (12701, ?, ?)')->execute([$fixture['users']['author'], 'Dedicated author comment.']);
        expectStatistics(getStoryStatistics($database, $fixture['users']['author'], 12701)['statistics']['commentCount'], 3, 'Author comments count, annotations do not');
    });
    $run('future tracking start and persisted configuration', static function (array $fixture) use ($database): void {
        $database->exec("UPDATE statisticsSettings SET trackingStartedAt = '2999-01-01 00:00:00' WHERE singleton = 1");
        try {
            ensureStatisticsTables($database);
            expectStatistics(statisticsTrackingStart($database), '2999-01-01 00:00:00', 'Normal initialization does not overwrite persisted start');
            $r = recordStatisticsVisit($database, $fixture['users']['readerA'], ['storyId' => 12701, 'chapterId' => 127011,
                'eventId' => '12700000-0000-4000-8000-000000000103', 'entryType' => 'story']);
            expectStatistics($r['recorded'], false, 'Events before configured start ignored');
            expectStatistics((int)$database->query('SELECT COUNT(*) FROM readingVisitEvents')->fetchColumn(), 0, 'No pre-start event written');
        } finally {
            $database->exec("UPDATE statisticsSettings SET trackingStartedAt = '2026-11-25 00:00:00' WHERE singleton = 1");
        }
    });
    $run('fixture collisions fail without deleting unrelated records', static function (array $fixture) use ($database): void {
        $database->prepare("INSERT INTO stories (storyId, createdBy, storyTitle, status) VALUES (12799, ?, 'Unrelated collision sentinel', 'published')")->execute([$fixture['users']['author']]);
        try {
            $failed = false;
            try { resetStatisticsFixtures($database); } catch (RuntimeException $error) {
                $failed = str_contains($error->getMessage(), 'Reserved nonexistent ID already exists');
            }
            expectStatistics($failed, true, 'Collision rejected');
            expectStatistics($database->query('SELECT storyTitle FROM stories WHERE storyId = 12799')->fetchColumn(), 'Unrelated collision sentinel', 'Collision record preserved');
            expectStatistics(getStoryStatistics($database, $fixture['users']['author'], 12701)['statistics']['totalViews'], 10, 'Failed reset leaves baseline unchanged');
        } finally {
            $database->exec('DELETE FROM stories WHERE storyId = 12799');
        }
    });
    return $results;
}
