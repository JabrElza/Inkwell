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
    },
    new FollowingStoriesTestRunner($client, $backend, $testing),
    $client
);

testSendResults($results);
