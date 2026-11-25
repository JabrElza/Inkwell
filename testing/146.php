<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/LibraryStorage.php';
require_once __DIR__ . '/TestHelper.php';

testRequireGetMethod();
testRequireDeveloperHost();
testSetJsonHeaders();

['backend' => $backend, 'testing' => $testing] = testUrls();

const LIBRARY_OWNER_EMAIL = 'librarytest@gmail.com';
const LIBRARY_OWNER_PASSWORD = 'librarypass';
const LIBRARY_OWNER_USERNAME = 'librarytest';
const LIBRARY_VIEWER_EMAIL = 'profileviewtest@gmail.com';
const LIBRARY_VIEWER_PASSWORD = 'profilepass';
const LIBRARY_VIEWER_USERNAME = 'profileviewtest';
const LIBRARY_STORY_TITLE = 'Library Test Story';

final class LibraryTestRunner extends TestRunner
{
    public function initialize(): array
    {
        $response = json_decode(
            $this->client->request('GET', $this->testing . 'Sprint4Init.php'),
            true
        );
        if (!is_array($response) || ($response['success'] ?? false) !== true) {
            throw new RuntimeException('Unable to initialize library fixtures');
        }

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

        $ownerUuid = $this->ensureUser(
            $database,
            LIBRARY_OWNER_EMAIL,
            LIBRARY_OWNER_USERNAME,
            LIBRARY_OWNER_PASSWORD,
            'Library',
            'Owner'
        );
        $viewerUuid = $this->ensureUser(
            $database,
            LIBRARY_VIEWER_EMAIL,
            LIBRARY_VIEWER_USERNAME,
            LIBRARY_VIEWER_PASSWORD,
            'Profile',
            'Viewer'
        );

        $statement = $database->prepare(
            "SELECT storyId FROM stories
             WHERE createdBy = :createdBy AND storyTitle = :storyTitle
             ORDER BY storyId
             LIMIT 1"
        );
        $statement->execute([
            ':createdBy' => $ownerUuid,
            ':storyTitle' => LIBRARY_STORY_TITLE,
        ]);
        $storyId = $statement->fetchColumn();
        if ($storyId === false) {
            $statement = $database->prepare(
                "INSERT INTO stories (createdBy, storyTitle, status)
                 VALUES (:createdBy, :storyTitle, 'published')"
            );
            $statement->execute([
                ':createdBy' => $ownerUuid,
                ':storyTitle' => LIBRARY_STORY_TITLE,
            ]);
            $storyId = $database->lastInsertId();
        } else {
            $statement = $database->prepare(
                "UPDATE stories SET status = 'published' WHERE storyId = :storyId"
            );
            $statement->execute([':storyId' => (int)$storyId]);
        }

        $chapterIds = [];
        for ($chapterNum = 1; $chapterNum <= 2; $chapterNum++) {
            $statement = $database->prepare(
                'SELECT chapterId FROM chapters
                 WHERE storyId = :storyId AND chapterNum = :chapterNum
                 LIMIT 1'
            );
            $statement->execute([
                ':storyId' => (int)$storyId,
                ':chapterNum' => $chapterNum,
            ]);
            $chapterId = $statement->fetchColumn();
            if ($chapterId === false) {
                $statement = $database->prepare(
                    "INSERT INTO chapters
                        (storyId, chapterNum, chapterTitle, chapterBody, status)
                     VALUES
                        (:storyId, :chapterNum, :chapterTitle, :chapterBody, 'published')"
                );
                $statement->execute([
                    ':storyId' => (int)$storyId,
                    ':chapterNum' => $chapterNum,
                    ':chapterTitle' => 'Chapter ' . $chapterNum,
                    ':chapterBody' => 'Library completion test chapter ' . $chapterNum . '.',
                ]);
                $chapterId = $database->lastInsertId();
            } else {
                $statement = $database->prepare(
                    "UPDATE chapters
                     SET status = 'published'
                     WHERE chapterId = :chapterId"
                );
                $statement->execute([':chapterId' => (int)$chapterId]);
            }
            $chapterIds[] = (int)$chapterId;
        }

        foreach (
            ['libraryCompletions', 'libraryAchievements', 'libraryVisibility']
            as $table
        ) {
            $statement = $database->prepare(
                "DELETE FROM {$table} WHERE userUuid = :userUuid"
            );
            $statement->execute([':userUuid' => $ownerUuid]);
        }

        return [
            'ownerUuid' => $ownerUuid,
            'viewerUuid' => $viewerUuid,
            'storyId' => (int)$storyId,
            'firstChapterId' => $chapterIds[0],
            'finalChapterId' => $chapterIds[1],
        ];
    }

    public function jsonRequest(
        string $method,
        string $endpoint,
        ?array $body = null
    ): array {
        $raw = $this->client->request(
            $method,
            $this->backend . $endpoint,
            [],
            $body
        );
        $response = json_decode($raw, true);
        if (!is_array($response)) {
            throw new RuntimeException(
                $method . ' ' . $endpoint . ' returned invalid JSON: ' . $raw
            );
        }

        return $response;
    }

    public function loginOwner(): void
    {
        $this->login(LIBRARY_OWNER_EMAIL, LIBRARY_OWNER_PASSWORD);
    }

    public function loginViewer(): void
    {
        $this->login(LIBRARY_VIEWER_EMAIL, LIBRARY_VIEWER_PASSWORD);
    }

    public function recordCompletion(int $storyId): array
    {
        return $this->jsonRequest(
            'POST',
            'RecordBookCompletion.php',
            ['storyId' => $storyId]
        );
    }

    public function setVisibility(string $visibility): array
    {
        return $this->jsonRequest(
            'POST',
            'UpdateLibraryVisibility.php',
            ['visibility' => $visibility]
        );
    }

    public function getLibrary(?string $username = null): array
    {
        $query = $username === null
            ? ''
            : '?library=' . rawurlencode($username);

        return $this->jsonRequest('GET', 'GetLibrary.php' . $query);
    }

    public function saveProgress(
        int $storyId,
        int $chapterId,
        float|string $percentage
    ): array {
        $raw = $this->client->request(
            'POST',
            $this->backend . 'SaveProgress.php',
            [
                'storyId' => $storyId,
                'chapterId' => $chapterId,
                'scrollPercentage' => $percentage,
            ]
        );
        $response = json_decode($raw, true);
        if (!is_array($response)) {
            throw new RuntimeException('SaveProgress.php returned invalid JSON: ' . $raw);
        }

        return $response;
    }

    public function assertCompletion(
        array $response,
        int $storyId,
        string $step
    ): void {
        $this->check(
            $step,
            [
                'success' => true,
                'storyId' => $storyId,
            ],
            [
                'success' => $response['success'] ?? null,
                'storyId' => $response['storyId'] ?? null,
            ]
        );
    }

    private function ensureUser(
        PDO $database,
        string $email,
        string $username,
        string $password,
        string $firstName,
        string $lastName
    ): string {
        $statement = $database->prepare(
            'SELECT uuid FROM users
             WHERE email = :email OR username = :username
             LIMIT 1'
        );
        $statement->execute([
            ':email' => $email,
            ':username' => $username,
        ]);
        $uuid = $statement->fetchColumn();
        $passwordHash = password_hash($password, PASSWORD_DEFAULT);
        if ($passwordHash === false) {
            throw new RuntimeException('Unable to hash library test password');
        }

        if ($uuid !== false) {
            $uuid = (string)$uuid;
            $statement = $database->prepare(
                'UPDATE users
                 SET email = :email, username = :username, password = :password,
                     firstName = :firstName, lastName = :lastName
                 WHERE uuid = :uuid'
            );
            $statement->execute([
                ':uuid' => $uuid,
                ':email' => $email,
                ':username' => $username,
                ':password' => $passwordHash,
                ':firstName' => $firstName,
                ':lastName' => $lastName,
            ]);
        } else {
            $bytes = random_bytes(16);
            $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
            $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
            $uuid = vsprintf(
                '%s%s-%s-%s-%s-%s%s%s',
                str_split(bin2hex($bytes), 4)
            );
            $statement = $database->prepare(
                'INSERT INTO users
                    (uuid, email, username, password, firstName, lastName)
                 VALUES
                    (:uuid, :email, :username, :password, :firstName, :lastName)'
            );
            $statement->execute([
                ':uuid' => $uuid,
                ':email' => $email,
                ':username' => $username,
                ':password' => $passwordHash,
                ':firstName' => $firstName,
                ':lastName' => $lastName,
            ]);
        }

        $statement = $database->prepare(
            'INSERT INTO profiles (uuid, description)
             VALUES (:uuid, :description)
             ON DUPLICATE KEY UPDATE description = :newDescription'
        );
        $statement->execute([
            ':uuid' => $uuid,
            ':description' => 'Library integration test account.',
            ':newDescription' => 'Library integration test account.',
        ]);

        return $uuid;
    }
}

$client = new TestClient();
$results = [];

$results[] = runTest(
    'Test 1: Record a completed book',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();

        $completion = $test->recordCompletion($fixture['storyId']);
        $test->assertCompletion(
            $completion,
            $fixture['storyId'],
            'POST RecordBookCompletion.php'
        );

        $library = $test->jsonRequest('GET', 'UserLibrary.php');
        $completedIds = array_map(
            static fn(array $book): int => (int)$book['storyId'],
            $library['completedBooks'] ?? []
        );
        $completedAuthors = array_map(
            static fn(array $book): string => (string)($book['author'] ?? ''),
            $library['completedBooks'] ?? []
        );
        $achievementIds = array_map(
            static fn(array $achievement): string => (string)$achievement['id'],
            $library['achievements'] ?? []
        );
        $test->check(
            'GET GetLibrary.php contains completion and achievement',
            [
                'success' => true,
                'completed' => true,
                'author' => true,
                'firstBookCompleted' => true,
            ],
            [
                'success' => $library['success'] ?? null,
                'completed' => in_array($fixture['storyId'], $completedIds, true),
                'author' => in_array(LIBRARY_OWNER_USERNAME, $completedAuthors, true),
                'firstBookCompleted' => in_array(
                    'first_book_completed',
                    $achievementIds,
                    true
                ),
            ]
        );
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 2: Save public library visibility',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();
        $test->recordCompletion($fixture['storyId']);
        $test->check(
            'POST UpdateLibraryVisibility.php public',
            ['success' => true, 'visibility' => 'public'],
            $test->setVisibility('public')
        );

        $test->loginViewer();
        $library = $test->getLibrary(LIBRARY_OWNER_USERNAME);
        $titles = array_map(
            static fn(array $book): string => (string)$book['title'],
            $library['completedBooks'] ?? []
        );
        $authors = array_map(
            static fn(array $book): string => (string)($book['author'] ?? ''),
            $library['completedBooks'] ?? []
        );
        $test->check(
            'GET another public library',
            [
                'success' => true,
                'visibility' => 'public',
                'containsStory' => true,
                'containsAuthor' => true,
            ],
            [
                'success' => $library['success'] ?? null,
                'visibility' => $library['visibility'] ?? null,
                'containsStory' => in_array(LIBRARY_STORY_TITLE, $titles, true),
                'containsAuthor' => in_array(
                    LIBRARY_OWNER_USERNAME,
                    $authors,
                    true
                ),
            ]
        );
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 3: Protect private library',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();
        $test->recordCompletion($fixture['storyId']);
        $test->setVisibility('private');

        $test->loginViewer();
        $test->check(
            'GET another private library',
            [
                'success' => true,
                'visibility' => 'private',
                'completedBooks' => [],
                'achievements' => [],
            ],
            $test->getLibrary(LIBRARY_OWNER_USERNAME)
        );

        $test->loginOwner();
        $library = $test->jsonRequest('GET', 'UserLibrary.php');
        $test->check(
            'GET private library as owner',
            [
                'visibility' => 'private',
                'completedCount' => 1,
            ],
            [
                'visibility' => $library['visibility'] ?? null,
                'completedCount' => count($library['completedBooks'] ?? []),
            ]
        );
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 4: Prevent duplicate completion records',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();

        $first = $test->recordCompletion($fixture['storyId']);
        $second = $test->recordCompletion($fixture['storyId']);
        $library = $test->getLibrary();

        $database = getDatabaseConnection();
        $statement = $database->prepare(
            'SELECT COUNT(*) FROM libraryCompletions
             WHERE userUuid = :userUuid AND storyId = :storyId'
        );
        $statement->execute([
            ':userUuid' => $fixture['ownerUuid'],
            ':storyId' => $fixture['storyId'],
        ]);
        $completionCount = (int)$statement->fetchColumn();
        $statement = $database->prepare(
            "SELECT COUNT(*) FROM libraryAchievements
             WHERE userUuid = :userUuid
               AND achievementCode = 'first_book_completed'"
        );
        $statement->execute([':userUuid' => $fixture['ownerUuid']]);
        $achievementCount = (int)$statement->fetchColumn();

        $test->check(
            'Duplicate completion remains idempotent',
            [
                'firstSuccess' => true,
                'secondSuccess' => true,
                'secondAlreadyRecorded' => true,
                'databaseCompletions' => 1,
                'libraryCompletions' => 1,
                'databaseAchievements' => 1,
            ],
            [
                'firstSuccess' => $first['success'] ?? null,
                'secondSuccess' => $second['success'] ?? null,
                'secondAlreadyRecorded' => $second['alreadyRecorded'] ?? null,
                'databaseCompletions' => $completionCount,
                'libraryCompletions' => count($library['completedBooks'] ?? []),
                'databaseAchievements' => $achievementCount,
            ]
        );
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 5: Frontend library facade matches dedicated endpoints',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();
        $test->recordCompletion($fixture['storyId']);

        $test->check(
            'POST UserLibrary.php action public',
            ['success' => true, 'visibility' => 'public'],
            $test->jsonRequest('POST', 'UserLibrary.php?action=public')
        );
        $library = $test->jsonRequest('GET', 'UserLibrary.php');
        $test->check(
            'GET UserLibrary.php owner shape',
            [
                'success' => true,
                'visibility' => 'public',
                'completedCount' => 1,
            ],
            [
                'success' => $library['success'] ?? null,
                'visibility' => $library['visibility'] ?? null,
                'completedCount' => count($library['completedBooks'] ?? []),
            ]
        );

        $test->loginViewer();
        $private = $test->jsonRequest(
            'GET',
            'UserLibrary.php?library=' . rawurlencode(LIBRARY_OWNER_USERNAME)
        );
        $test->check(
            'GET UserLibrary.php public viewer access',
            ['visibility' => 'public', 'completedCount' => 1],
            [
                'visibility' => $private['visibility'] ?? null,
                'completedCount' => count($private['completedBooks'] ?? []),
            ]
        );

        $test->loginOwner();
        $test->check(
            'POST UserLibrary.php action private',
            ['success' => true, 'visibility' => 'private'],
            $test->jsonRequest('POST', 'UserLibrary.php?action=private')
        );
        $test->loginViewer();
        $test->check(
            'GET UserLibrary.php sanitizes private library',
            [
                'success' => true,
                'visibility' => 'private',
                'completedBooks' => [],
                'achievements' => [],
            ],
            $test->jsonRequest(
                'GET',
                'UserLibrary.php?library=' . rawurlencode(LIBRARY_OWNER_USERNAME)
            )
        );
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 6: Progress completion requires 90% of the final chapter',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();

        $test->saveProgress(
            $fixture['storyId'],
            $fixture['firstChapterId'],
            100
        );
        $library = $test->getLibrary();
        $test->check(
            'First chapter does not complete the story',
            0,
            count($library['completedBooks'] ?? [])
        );

        $test->saveProgress(
            $fixture['storyId'],
            $fixture['finalChapterId'],
            '89.99'
        );
        $library = $test->jsonRequest('GET', 'UserLibrary.php');
        $test->check(
            'Final chapter below 90% does not complete the story',
            [
                'completedCount' => 0,
                'storedProgress' => 90,
            ],
            [
                'completedCount' => count($library['completedBooks'] ?? []),
                'storedProgress' => (function () use ($fixture): ?int {
                    $statement = getDatabaseConnection()->prepare(
                        'SELECT scrollPercentage FROM StoryProgress
                         WHERE uuid = :uuid AND storyId = :storyId'
                    );
                    $statement->execute([
                        ':uuid' => $fixture['ownerUuid'],
                        ':storyId' => $fixture['storyId'],
                    ]);
                    $value = $statement->fetchColumn();
                    return $value === false ? null : (int)$value;
                })(),
            ]
        );

        $test->saveProgress(
            $fixture['storyId'],
            $fixture['finalChapterId'],
            90
        );
        $library = $test->jsonRequest('GET', 'UserLibrary.php');
        $test->check(
            'Final chapter at 90% completes the story',
            1,
            count($library['completedBooks'] ?? [])
        );
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 7: Unpublished completed stories remain owner history only',
    static function (LibraryTestRunner $test): void {
        $fixture = $test->initialize();
        $test->loginOwner();
        $test->recordCompletion($fixture['storyId']);

        $database = getDatabaseConnection();
        $statement = $database->prepare(
            "UPDATE stories SET status = 'draft' WHERE storyId = :storyId"
        );
        $statement->execute([':storyId' => $fixture['storyId']]);

        $ownerLibrary = $test->getLibrary();
        $test->check(
            'Owner retains unpublished completion history',
            [
                'completedCount' => 1,
                'canOpen' => false,
            ],
            [
                'completedCount' => count($ownerLibrary['completedBooks'] ?? []),
                'canOpen' => $ownerLibrary['completedBooks'][0]['canOpen'] ?? null,
            ]
        );

        $test->loginViewer();
        $viewerLibrary = $test->getLibrary(LIBRARY_OWNER_USERNAME);
        $test->check(
            'Other viewers cannot see unpublished completion history',
            0,
            count($viewerLibrary['completedBooks'] ?? [])
        );

        $statement = $database->prepare(
            "UPDATE stories SET status = 'published' WHERE storyId = :storyId"
        );
        $statement->execute([':storyId' => $fixture['storyId']]);
    },
    new LibraryTestRunner($client, $backend, $testing),
    $client
);

testSendResults($results);
