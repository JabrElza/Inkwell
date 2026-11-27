<?php

declare(strict_types=1);

// CLI integration suite. Never includes deployed database credentials.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/StatisticsFixtures.php';
require_once __DIR__ . '/../backend/Auth.php';

$dsn = getenv('AHA_STATISTICS_TEST_DSN') ?: '';
if (!preg_match('/^mysql:host=127\.0\.0\.1;port=\d+;dbname=[a-z0-9_]+_statistics_test(?:;charset=utf8mb4)?$/D', $dsn)) {
    fwrite(STDERR, "Set AHA_STATISTICS_TEST_DSN to an isolated loopback database ending in _statistics_test.\n");
    exit(1);
}
$database = new PDO($dsn, getenv('AHA_STATISTICS_TEST_USER') ?: 'root', getenv('AHA_STATISTICS_TEST_PASSWORD') ?: '', [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);
putenv('AHA_STATISTICS_TEST_MODE=1');
putenv('AHA_STATISTICS_TEST_DATABASE=' . $database->query('SELECT DATABASE()')->fetchColumn());
putenv('AHA_STATISTICS_TRACKING_STARTED_AT=2026-11-25T00:00:00Z');

if (($argv[1] ?? '') === '--visit-worker') {
    $visit = json_decode($argv[3] ?? '', true, 512, JSON_THROW_ON_ERROR);
    echo json_encode(recordStatisticsVisit($database, $argv[2], $visit));
    exit;
}

// A minimal instance of the existing base schema, only in the isolated test DB.
foreach ([
    'users' => 'uuid CHAR(36) PRIMARY KEY, email VARCHAR(255) UNIQUE NOT NULL, username VARCHAR(255) UNIQUE NOT NULL, password VARCHAR(255) NOT NULL, firstName VARCHAR(255), lastName VARCHAR(255)',
    'profiles' => 'uuid CHAR(36) PRIMARY KEY, description TEXT',
    'sessions' => 'token_hash CHAR(64) PRIMARY KEY, uuid CHAR(36) NOT NULL, expires_at DATETIME NOT NULL',
    'stories' => "storyId INT AUTO_INCREMENT PRIMARY KEY, createdBy CHAR(36) NOT NULL, storyTitle VARCHAR(255) NOT NULL, description TEXT, status ENUM('draft','published') NOT NULL, coverUrl TEXT NULL",
    'chapters' => "chapterId INT AUTO_INCREMENT PRIMARY KEY, storyId INT NOT NULL, chapterNum INT NOT NULL, chapterTitle VARCHAR(255), chapterBody LONGTEXT, status ENUM('draft','published') NOT NULL",
    'storyRatings' => 'storyId INT NOT NULL, userId CHAR(36) NOT NULL, rating INT NOT NULL, PRIMARY KEY(storyId,userId)',
    'storyCollaborators' => 'storyId INT NOT NULL, userUuid CHAR(36) NOT NULL, PRIMARY KEY(storyId,userUuid)',
    'bookmarks' => 'storyId INT NOT NULL, userUuid CHAR(36) NOT NULL, PRIMARY KEY(storyId,userUuid)',
] as $table => $columns) {
    $database->exec("CREATE TABLE IF NOT EXISTS `{$table}` ({$columns}) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
}

function expectStatistics(mixed $actual, mixed $expected, string $message): void
{
    if ($actual !== $expected) {
        throw new RuntimeException($message . ': ' . json_encode(['expected' => $expected, 'actual' => $actual]));
    }
}

function baselineStory(): array
{
    return ['success' => true, 'story' => ['storyId' => 12701, 'storyTitle' => 'Statistics Test Story'],
        'trackingStartedAt' => '2026-11-25T00:00:00Z',
        'statistics' => ['totalViews' => 10, 'uniqueReaders' => 4, 'completedReaders' => 2, 'completionRate' => 50,
            'averageRating' => 4.5, 'ratingCount' => 2, 'commentCount' => 2],
        'chapters' => [
            ['chapterId' => 127011, 'chapterNum' => 1, 'chapterTitle' => 'Chapter 1', 'statistics' => ['views' => 8, 'uniqueReaders' => 4, 'completedReaders' => 3, 'completionRate' => 75]],
            ['chapterId' => 127012, 'chapterNum' => 2, 'chapterTitle' => 'Chapter 2', 'statistics' => ['views' => 4, 'uniqueReaders' => 2, 'completedReaders' => 2, 'completionRate' => 100]],
        ]];
}

// Stage actual endpoint files with a local-only database adapter, not a mock PDO.
$site = sys_get_temp_dir() . '/aha-statistics-' . bin2hex(random_bytes(8));
mkdir($site . '/backend', 0700, true);
$files = ['Auth.php', 'Response.php', 'LibraryStorage.php', 'StatisticsStorage.php', 'StatisticsEndpoint.php',
    'GetStoryStatistics.php', 'GetChapterStatistics.php', 'RecordReadingVisit.php', 'SaveProgress.php', 'GetProgress.php'];
foreach ($files as $file) {
    copy(__DIR__ . '/../backend/' . $file, $site . '/backend/' . $file);
}
file_put_contents($site . '/backend/dbCredentials.php', <<<'PHP'
<?php
function getDatabaseConnection(): PDO {
    return new PDO(getenv('AHA_STATISTICS_TEST_DSN'), getenv('AHA_STATISTICS_TEST_USER') ?: 'root', getenv('AHA_STATISTICS_TEST_PASSWORD') ?: '', [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES=>false]);
}
PHP);
$socket = stream_socket_server('tcp://127.0.0.1:0', $errorCode, $errorMessage);
if ($socket === false) {
    throw new RuntimeException($errorMessage);
}
$address = stream_socket_get_name($socket, false);
fclose($socket);
$server = proc_open([PHP_BINARY, '-S', $address, '-t', $site], [0 => ['pipe', 'r'],
    1 => ['file', $site . '/server.log', 'a'], 2 => ['file', $site . '/server.log', 'a']], $pipes);
if (!is_resource($server)) {
    throw new RuntimeException('Unable to start local PHP test server');
}
fclose($pipes[0]);
$ready = false;
for ($i = 0; $i < 100; $i++) {
    $probe = @stream_socket_client('tcp://' . $address, $errorCode, $errorMessage, 0.1);
    if ($probe !== false) { fclose($probe); $ready = true; break; }
    usleep(50000);
}
if (!$ready) {
    proc_terminate($server);
    throw new RuntimeException('Local test server did not start; see ' . $site . '/server.log');
}
$base = 'http://' . $address . '/backend/';

function requestStatistics(string $endpoint, ?string $token, string $method = 'GET', ?array $body = null, bool $csrf = true, bool $form = false): array
{
    global $base;
    $headers = ['Accept: application/json'];
    if ($token !== null) {
        $headers[] = 'Cookie: AHAAuthCookie=' . $token;
        if ($csrf && $method !== 'GET') { $headers[] = 'X-CSRF-Token: ' . getCsrfToken($token); }
    }
    $options = ['method' => $method, 'ignore_errors' => true, 'timeout' => 10];
    if ($body !== null) {
        $headers[] = $form ? 'Content-Type: application/x-www-form-urlencoded' : 'Content-Type: application/json';
        $options['content'] = $form ? http_build_query($body) : json_encode($body);
    }
    $options['header'] = implode("\r\n", $headers);
    $text = file_get_contents($base . $endpoint, false, stream_context_create(['http' => $options]));
    $responseHeaders = $http_response_header ?? [];
    preg_match('/\s(\d{3})\s/', $responseHeaders[0] ?? '', $status);
    return ['status' => (int)($status[1] ?? 0), 'headers' => implode("\n", $responseHeaders),
        'body' => json_decode($text ?: '', true, 512, JSON_THROW_ON_ERROR)];
}
function expectError(array $response, int $status, string $message): void
{
    expectStatistics($response['status'], $status, 'HTTP status');
    expectStatistics($response['body'], ['success' => false, 'error' => $message], 'Error response');
}
function visitStatistics(string $token, int $chapter = 127011, string $entryType = 'story', int $event = 1, int $story = 12701): array
{
    return requestStatistics('RecordReadingVisit.php', $token, 'POST', [
        'storyId' => $story, 'chapterId' => $chapter, 'entryType' => $entryType,
        'eventId' => sprintf('12700000-0000-4000-8000-%012d', $event),
    ]);
}

$results = [];
try {
    // Each numbered scenario restores the documented baseline independently.
    for ($case = 1; $case <= 16; $case++) {
        $fixture = resetStatisticsFixtures($database);
        $tokens = [];
        foreach ($fixture['users'] as $role => $uuid) { $tokens[$role] = createSession($database, $uuid); }
        $owner = $tokens['author']; $reader = $tokens['readerA'];
        $story = static fn() => requestStatistics('GetStoryStatistics.php?storyId=12701', $owner)['body'];
        try {
            switch ($case) {
                case 1:
                    $r = requestStatistics('GetStoryStatistics.php?storyId=12701', $owner);
                    expectStatistics($r['status'], 200, 'Story status');
                    expectStatistics($r['body'], baselineStory(), 'S1');
                    expectStatistics(str_contains(strtolower($r['headers']), 'no-store'), true, 'Private cache header');
                    expectStatistics($story(), baselineStory(), 'Repeated reads do not record visits');
                    break;
                case 2:
                    foreach (baselineStory()['chapters'] as $c) {
                        $metrics = $c['statistics']; unset($c['statistics']);
                        $r = requestStatistics('GetChapterStatistics.php?chapterId=' . $c['chapterId'], $owner);
                        expectStatistics($r['status'], 200, 'Chapter status');
                        expectStatistics($r['body'], ['success' => true, 'storyId' => 12701, 'chapter' => $c, 'statistics' => $metrics], 'C1/C2');
                    }
                    break;
                case 3:
                    $empty = requestStatistics('GetStoryStatistics.php?storyId=12702', $owner)['body'];
                    expectStatistics($empty['statistics'], ['totalViews' => 0, 'uniqueReaders' => 0, 'completedReaders' => 0, 'completionRate' => null, 'averageRating' => null, 'ratingCount' => 0, 'commentCount' => 0], 'S2');
                    expectStatistics(requestStatistics('GetChapterStatistics.php?chapterId=127021', $owner)['body']['statistics'], ['views' => 0, 'uniqueReaders' => 0, 'completedReaders' => 0, 'completionRate' => null], 'C3');
                    break;
                case 4:
                    expectStatistics(requestStatistics('GetStoryStatistics.php?storyId=12703', $owner)['body']['chapters'], [], 'S3 empty chapters');
                    break;
                case 5:
                    foreach ([$reader, $tokens['seed4']] as $token) {
                        foreach (['GetStoryStatistics.php?storyId=12701', 'GetChapterStatistics.php?chapterId=127011'] as $url) {
                            expectError(requestStatistics($url, $token), 403, 'You do not have permission to view these statistics.');
                        }
                    }
                    break;
                case 6:
                    foreach ([null, str_repeat('a', 64)] as $token) {
                        foreach (['GetStoryStatistics.php?storyId=12701', 'GetChapterStatistics.php?chapterId=127011'] as $url) {
                            expectError(requestStatistics($url, $token), 401, 'Authentication required');
                        }
                    }
                    break;
                case 7:
                    foreach (['story' => 'GetStoryStatistics', 'chapter' => 'GetChapterStatistics'] as $type => $endpoint) {
                        foreach (['', '0', '-1', 'abc', '1.5', 'true', '2147483648'] as $id) {
                            expectError(requestStatistics($endpoint . '.php?' . $type . 'Id=' . $id, $owner), 400, 'Valid ' . $type . 'Id is required');
                        }
                    }
                    break;
                case 8:
                    expectError(requestStatistics('GetStoryStatistics.php?storyId=12799', $owner), 404, 'Story not found');
                    expectError(requestStatistics('GetChapterStatistics.php?chapterId=127999', $owner), 404, 'Chapter not found');
                    break;
                case 9:
                    foreach (['GetStoryStatistics.php?storyId=12701', 'GetChapterStatistics.php?chapterId=127011'] as $url) {
                        $r = requestStatistics($url, $owner, 'POST', []);
                        expectError($r, 405, 'Method not allowed');
                        expectStatistics(str_contains($r['headers'], 'Allow: GET'), true, 'Allow header');
                    }
                    break;
                case 10:
                    visitStatistics($reader, event: 1); visitStatistics($reader, event: 2); visitStatistics($tokens['readerB'], event: 3);
                    $s = $story()['statistics'];
                    expectStatistics([$s['totalViews'], $s['uniqueReaders'], $s['completedReaders'], $s['completionRate'], $s['averageRating'], $s['commentCount']], [13, 6, 2, 33.33, 4.5, 2], 'Repeated readers');
                    expectStatistics($story()['chapters'][0]['statistics'], ['views' => 11, 'uniqueReaders' => 6, 'completedReaders' => 3, 'completionRate' => 50], 'Chapter entries');
                    break;
                case 11:
                    expectStatistics(visitStatistics($reader)['body'], ['success' => true, 'recorded' => true], 'Initial visit');
                    expectStatistics(visitStatistics($reader)['body'], ['success' => true, 'recorded' => false], 'Retry');
                    expectError(visitStatistics($reader, chapter: 127012), 409, 'eventId has already been used for a different visit');
                    expectStatistics($story()['statistics']['totalViews'], 11, 'Retry counted once');
                    break;
                case 12:
                    expectStatistics(visitStatistics($owner)['body'], ['success' => true, 'recorded' => false], 'Owner exclusion');
                    expectStatistics(visitStatistics($owner, 127012, 'chapter', 2)['body']['recorded'], false, 'Owner chapter exclusion');
                    expectStatistics($story(), baselineStory(), 'Owner leaves baseline unchanged');
                    break;
                case 13:
                    visitStatistics($reader, 127012);
                    foreach ([89, 89.9, 90, 90, 20] as $percent) {
                        $r = requestStatistics('SaveProgress.php', $reader, 'POST', ['storyId' => 12701, 'chapterId' => 127012, 'scrollPercentage' => $percent], form: true);
                        expectStatistics($r['body'], ['success' => true], 'Progress save');
                        $s = $story(); $finished = $percent < 90 && $percent !== 20 ? 2 : 3;
                        expectStatistics($s['statistics']['completedReaders'], $finished, 'Final chapter story completion');
                        expectStatistics($s['chapters'][1]['statistics']['completedReaders'], $finished, 'Raw chapter completion threshold and retention');
                        expectStatistics($s['statistics']['totalViews'], 11, 'Saves do not add views');
                    }
                    expectStatistics(requestStatistics('GetProgress.php?storyId=12701', $reader)['body']['scrollPercentage'], 20, 'Latest bookmark retained independently of max progress');
                    break;
                case 14:
                    visitStatistics($reader); visitStatistics($reader, 127012, 'chapter', 2);
                    $s = $story();
                    expectStatistics($s['statistics']['totalViews'], 11, 'Chapter switch story views');
                    expectStatistics($s['chapters'][0]['statistics']['views'], 9, 'Initial chapter view');
                    expectStatistics($s['chapters'][1]['statistics'], ['views' => 5, 'uniqueReaders' => 3, 'completedReaders' => 2, 'completionRate' => 66.67], 'Switched chapter');
                    break;
                case 15:
                    $body = ['storyId' => 12701, 'chapterId' => 127011, 'eventId' => '12700000-0000-4000-8000-000000000017', 'entryType' => 'story'];
                    expectError(requestStatistics('RecordReadingVisit.php', $reader, 'POST', $body, false), 403, 'Invalid CSRF token');
                    foreach ([127021, 127013, 127999] as $chapter) { expectError(visitStatistics($reader, $chapter), 404, 'Chapter not found'); }
                    expectStatistics($story(), baselineStory(), 'Rejected resources do not write');
                    break;
                case 16:
                    foreach ([['eventId' => 'not-a-uuid', 'entryType' => 'story', 'error' => 'Valid eventId is required'],
                        ['eventId' => '12700000-0000-4000-8000-000000000020', 'entryType' => 'autosave', 'error' => 'entryType must be story or chapter']] as $input) {
                        $message = $input['error']; unset($input['error']);
                        expectError(requestStatistics('RecordReadingVisit.php', $reader, 'POST', ['storyId' => 12701, 'chapterId' => 127011] + $input), 400, $message);
                    }
                    expectStatistics($story(), baselineStory(), 'Invalid inputs do not write');
                    break;
            }
            $results[] = ['test' => $case, 'passed' => true];
            echo 'PASS backend task test ' . $case . PHP_EOL;
        } catch (Throwable $error) {
            $results[] = ['test' => $case, 'passed' => false, 'error' => $error->getMessage()];
            echo 'FAIL backend task test ' . $case . ': ' . $error->getMessage() . PHP_EOL;
        }
    }
    require_once __DIR__ . '/StatisticsEdgeTests.php';
    foreach (runStatisticsEdgeTests($database) as $result) {
        $results[] = $result;
        echo ($result['passed'] ? 'PASS ' : 'FAIL ') . $result['test'] . (isset($result['error']) ? ': ' . $result['error'] : '') . PHP_EOL;
    }
    resetStatisticsFixtures($database);
} finally {
    proc_terminate($server);
    proc_close($server);
    // Only the random, just-created temporary site is removed; retain the server log for diagnosis.
    foreach ($files as $file) { unlink($site . '/backend/' . $file); }
    unlink($site . '/backend/dbCredentials.php');
    rmdir($site . '/backend');
}
echo json_encode(['results' => $results, 'serverLog' => $site . '/server.log'], JSON_PRETTY_PRINT) . PHP_EOL;
exit(count(array_filter($results, static fn(array $r): bool => !$r['passed'])) === 0 ? 0 : 1);
