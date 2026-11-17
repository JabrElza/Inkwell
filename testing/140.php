<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/TestHelper.php';

testRequireGetMethod();
testRequireDeveloperHost();
testSetJsonHeaders();

['backend' => $backend, 'testing' => $testing] = testUrls();

final class FollowingStoriesTestRunner extends TestRunner
{
    public function initialize(): void
    {
        $response = json_decode(
            $this->client->request('GET', $this->testing . 'Sprint4Init.php'),
            true
        );
        $this->check(
            'GET Sprint4Init.php',
            true,
            is_array($response) && ($response['success'] ?? false) === true
        );

        $database = getDatabaseConnection();
        $database->prepare(
            'DELETE FROM StoryProgress
             WHERE uuid IN (SELECT uuid FROM users WHERE username IN ("A", "B", "C", "D"))'
        )->execute();
    }

    public function storyId(string $username, string $title): int
    {
        $statement = getDatabaseConnection()->prepare(
            'SELECT stories.storyId
             FROM stories
             INNER JOIN users ON users.uuid = stories.createdBy
             WHERE users.username = :username AND stories.storyTitle = :title
             LIMIT 1'
        );
        $statement->execute([':username' => $username, ':title' => $title]);
        $storyId = $statement->fetchColumn();
        if ($storyId === false) {
            throw new RuntimeException("Story not found: $username/$title");
        }

        return (int)$storyId;
    }

    public function firstChapterId(int $storyId): int
    {
        $statement = getDatabaseConnection()->prepare(
            'SELECT chapterId FROM chapters WHERE storyId = :storyId ORDER BY chapterNum LIMIT 1'
        );
        $statement->execute([':storyId' => $storyId]);
        $chapterId = $statement->fetchColumn();
        if ($chapterId === false) {
            throw new RuntimeException("Chapter not found: story $storyId");
        }

        return (int)$chapterId;
    }

    public function saveProgress(int $storyId, int $chapterId, int $percentage): void
    {
        $response = json_decode($this->client->request(
            'POST',
            $this->backend . 'SaveProgress.php',
            [
                'storyId' => $storyId,
                'chapterId' => $chapterId,
                'scrollPercentage' => $percentage,
            ]
        ), true);
        $this->check(
            'POST SaveProgress.php',
            ['success' => true],
            is_array($response) ? $response : null
        );
    }

    public function seedProgress(string $username, int $storyId, int $chapterId, int $percentage): void
    {
        $database = getDatabaseConnection();
        $statement = $database->prepare(
            'INSERT INTO StoryProgress (uuid, storyId, chapterId, scrollPercentage)
             SELECT uuid, :storyId, :chapterId, :percentage FROM users WHERE username = :username
             ON DUPLICATE KEY UPDATE
                 chapterId = VALUES(chapterId),
                 scrollPercentage = VALUES(scrollPercentage)'
        );
        $statement->execute([
            ':storyId' => $storyId,
            ':chapterId' => $chapterId,
            ':percentage' => $percentage,
            ':username' => $username,
        ]);
    }

    public function seedEmptyProgress(string $username, int $storyId): void
    {
        getDatabaseConnection()->prepare(
            'INSERT INTO StoryProgress (uuid, storyId, chapterId, scrollPercentage)
             SELECT uuid, :storyId, NULL, NULL FROM users WHERE username = :username
             ON DUPLICATE KEY UPDATE chapterId = NULL, scrollPercentage = NULL'
        )->execute([':storyId' => $storyId, ':username' => $username]);
    }

    public function expectFollowingOrder(array $expectedIds, array $expectedStates): void
    {
        $response = json_decode(
            $this->client->request('GET', $this->backend . 'GetFollowingFeed.php'),
            true
        );
        $stories = is_array($response) ? ($response['stories'] ?? null) : null;
        $actualIds = is_array($stories)
            ? array_map(static fn(array $story): int => (int)$story['storyId'], $stories)
            : null;
        $actualStates = is_array($stories)
            ? array_map(static fn(array $story): string => (string)$story['readState'], $stories)
            : null;

        $this->check('GET GetFollowingFeed.php story order', $expectedIds, $actualIds);
        $this->check('GET GetFollowingFeed.php read states', $expectedStates, $actualStates);
    }

    public function publishStory(int $storyId): void
    {
        $database = getDatabaseConnection();
        $database->beginTransaction();
        try {
            $database->prepare(
                "UPDATE stories SET status = 'published' WHERE storyId = :storyId"
            )->execute([':storyId' => $storyId]);
            $database->prepare(
                "UPDATE chapters SET status = 'published' WHERE storyId = :storyId"
            )->execute([':storyId' => $storyId]);
            $database->commit();
        } catch (Throwable $exception) {
            $database->rollBack();
            throw $exception;
        }
    }

    public function expectSafeFailure(string $method, string $endpoint, string $error): void
    {
        $raw = $this->client->request($method, $this->backend . $endpoint);
        $response = json_decode($raw, true);
        $isSafe = is_array($response)
            && ($response['success'] ?? null) === false
            && ($response['error'] ?? null) === $error
            && !array_key_exists('storyId', $response)
            && !array_key_exists('stories', $response)
            && !array_key_exists('followed_stories', $response);
        $this->check($method . ' ' . $endpoint . ' safe failure', true, $isSafe);
    }

    public function expectRichStory(
        int $storyId,
        string $title,
        string $author,
        string $state,
        ?int $percentage
    ): void {
        $response = json_decode(
            $this->client->request('GET', $this->backend . 'GetFollowingFeed.php'),
            true
        );
        $stories = is_array($response) ? ($response['stories'] ?? null) : null;
        $story = is_array($stories) ? array_values(array_filter(
            $stories,
            static fn(mixed $candidate): bool => is_array($candidate)
                && (int)($candidate['storyId'] ?? 0) === $storyId
        ))[0] ?? null : null;

        $actual = is_array($story) ? [
            'storyId' => $story['storyId'] ?? null,
            'storyTitle' => $story['storyTitle'] ?? null,
            'author' => $story['author'] ?? null,
            'readState' => $story['readState'] ?? null,
            'readingProgress' => $story['readingProgress'] ?? null,
            'hasSensitiveOwnerId' => array_key_exists('createdBy', $story),
        ] : null;

        $this->check(
            'GET GetFollowingFeed.php story fields',
            [
                'storyId' => $storyId,
                'storyTitle' => $title,
                'author' => $author,
                'readState' => $state,
                'readingProgress' => $percentage,
                'hasSensitiveOwnerId' => false,
            ],
            $actual
        );
    }

    public function followingFeedResponse(): array
    {
        $response = json_decode(
            $this->client->request('GET', $this->backend . 'GetFollowingFeed.php'),
            true
        );
        if (!is_array($response)) {
            throw new RuntimeException('Invalid following feed response');
        }

        return $response;
    }
}

$client = new TestClient();
$results = [];

$results[] = runTest(
    'Test 1: Published stories from followed authors',
    static function (FollowingStoriesTestRunner $test): void {
        $test->initialize();
        $b1 = $test->storyId('B', 'B1');
        $b2 = $test->storyId('B', 'B2');
        $d1 = $test->storyId('D', 'D1');
        $d2 = $test->storyId('D', 'D2');

        $test->login('a@a.a', 'papasoso');
        $test->expect(
            'GET',
            'GetFollowingStories.php',
            ['success' => true, 'followed_stories' => [$b1, $b2, $d1]]
        );

        $test->expect(
            'POST',
            'Follow.php?target_username=C&action=unfollow',
            ['success' => true, 'following' => false]
        );
        $test->expect(
            'GET',
            'GetFollowingStories.php',
            ['success' => true, 'followed_stories' => [$b1, $b2, $d1]]
        );

        $test->publishStory($d2);
        $test->expect(
            'GET',
            'GetFollowingStories.php',
            ['success' => true, 'followed_stories' => [$b1, $b2, $d1, $d2]]
        );

        $test->logout();
        $test->login('b@b.b', 'papasoso');
        $test->expect(
            'GET',
            'GetFollowingStories.php',
            ['success' => true, 'followed_stories' => []]
        );
        $test->expect(
            'GET',
            'GetFollowingFeed.php',
            ['success' => true, 'stories' => []]
        );
    },
    new FollowingStoriesTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 2: Unauthorized access does not reveal stories',
    static function (FollowingStoriesTestRunner $test): void {
        $test->initialize();
        $test->expect(
            'GET',
            'GetFollowingStories.php',
            ['success' => false, 'error' => 'Not authenticated']
        );
        $test->expectSafeFailure('POST', 'GetFollowingStories.php', 'Method not allowed');
        $test->expectSafeFailure('GET', 'GetFollowingStories.php?unexpected=1', 'Undefined request');
        $test->expectSafeFailure('GET', 'GetFollowingFeed.php', 'Not authenticated');
        $test->expectSafeFailure('POST', 'GetFollowingFeed.php', 'Method not allowed');
    },
    new FollowingStoriesTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 3: Unread stories sort before read or started stories',
    static function (FollowingStoriesTestRunner $test): void {
        $test->initialize();
        $b1 = $test->storyId('B', 'B1');
        $b2 = $test->storyId('B', 'B2');
        $d1 = $test->storyId('D', 'D1');

        $test->login('a@a.a', 'papasoso');
        $test->expectFollowingOrder(
            [$d1, $b2, $b1],
            ['unread', 'unread', 'unread']
        );

        $test->saveProgress($d1, $test->firstChapterId($d1), 25);
        $test->expectFollowingOrder(
            [$b2, $b1, $d1],
            ['unread', 'unread', 'started']
        );
    },
    new FollowingStoriesTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 4: Read state boundaries and user isolation',
    static function (FollowingStoriesTestRunner $test): void {
        $test->initialize();
        $b1 = $test->storyId('B', 'B1');
        $chapterId = $test->firstChapterId($b1);

        $test->login('a@a.a', 'papasoso');
        $test->seedEmptyProgress('A', $b1);
        $test->expect('GET', 'GetProgress.php?storyId=' . $b1, [
            'success' => true,
            'storyId' => $b1,
            'chapterId' => $chapterId,
            'scrollPercentage' => 0,
        ]);
        $test->expectRichStory($b1, 'B1', 'B', 'started', 0);

        $test->saveProgress($b1, $chapterId, 1);
        $test->expectRichStory($b1, 'B1', 'B', 'started', 1);

        $test->logout();
        $test->seedProgress('A', $b1, $chapterId, 80);
        $test->seedProgress('B', $b1, $chapterId, 20);
        $test->login('a@a.a', 'papasoso');
        $test->expectRichStory($b1, 'B1', 'B', 'started', 80);

        $test->seedProgress('B', $b1, $chapterId, 100);
        $test->expectRichStory($b1, 'B1', 'B', 'started', 80);
    },
    new FollowingStoriesTestRunner($client, $backend, $testing),
    $client
);

$results[] = runTest(
    'Test 5: Rich feed excludes unpublished and unfollowed stories',
    static function (FollowingStoriesTestRunner $test): void {
        $test->initialize();
        $b1 = $test->storyId('B', 'B1');
        $d2 = $test->storyId('D', 'D2');
        $unfollowed = $test->storyId('UnfollowedAuthor', 'Unfollowed Story');

        $test->login('a@a.a', 'papasoso');
        $response = $test->followingFeedResponse();
        $stories = $response['stories'] ?? null;
        $ids = is_array($stories)
            ? array_map(static fn(array $story): int => (int)$story['storyId'], $stories)
            : [];

        $test->check('GET GetFollowingFeed.php includes followed published story', true, in_array($b1, $ids, true));
        $test->check('GET GetFollowingFeed.php excludes unpublished story', false, in_array($d2, $ids, true));
        $test->check('GET GetFollowingFeed.php excludes unfollowed author', false, in_array($unfollowed, $ids, true));
        $test->check(
            'GET GetFollowingFeed.php returns valid read-state values',
            true,
            is_array($stories)
                && array_reduce(
                    $stories,
                    static fn(bool $valid, array $story): bool => $valid
                        && in_array($story['readState'] ?? null, ['unread', 'started'], true),
                    true
                )
        );
    },
    new FollowingStoriesTestRunner($client, $backend, $testing),
    $client
);

testSendResults($results);
