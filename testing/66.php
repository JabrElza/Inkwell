<?php

declare(strict_types=1);

require_once __DIR__ . '/TestHelper.php';
testRequireGetMethod();
testRequireDeveloperHost();
testSetJsonHeaders();

['backend' => $backend, 'testing' => $testing] = testUrls();

const KATHY_EMAIL = 'katherine@oortcloud.com';
const KATHY_PASSWORD = 'mechalily';
const STORY_ID = 346;
const CHAPTER_ID = 295;

final class ProgressTestRunner extends TestRunner
{
    public function request(string $method, string $endpoint, array $form = []): string
    {
        return $this->client->request($method, $this->backend . $endpoint, $form);
    }

    public function setup(): void
    {
        $raw = $this->client->request('GET', $this->testing . '6.php?test=1');
        $actual = json_decode($raw, true);
        $this->check(
            'GET 6.php?test=1',
            ['success' => true],
            is_array($actual) ? $actual : $raw
        );
    }

    public function expectInvalid(string $method, string $endpoint, array $form = []): void
    {
        $raw = $this->client->request($method, $this->backend . $endpoint, $form);
        $actual = json_decode($raw, true);
        $this->check(
            $method . ' ' . $endpoint . ' returns an error response',
            true,
            is_array($actual)
                && ($actual['success'] ?? null) === false
                && is_string($actual['error'] ?? null)
                && $actual['error'] !== ''
        );
    }
}

$client = new TestClient();
$results = [];

$results[] = runTest('Test 1: Get progress', static function (ProgressTestRunner $t): void {
    $t->setup();
    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $t->expect('GET', 'GetProgress.php?storyId=' . STORY_ID, [
        'success' => true,
        'storyId' => STORY_ID,
        'chapterId' => null,
        'scrollPercentage' => null,
    ]);
}, new ProgressTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Test 2: Save and get progress', static function (ProgressTestRunner $t): void {
    $t->setup();
    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $raw = $t->request('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 25,
    ]);
    $actual = json_decode($raw, true);
    $t->check('POST SaveProgress.php', ['success' => true], is_array($actual) ? $actual : $raw);
    $t->expect('GET', 'GetProgress.php?storyId=' . STORY_ID, [
        'success' => true,
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 25,
    ]);
}, new ProgressTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Test 3: Invalid accesses', static function (ProgressTestRunner $t): void {
    $t->expectInvalid('GET', 'GetProgress.php?storyId=' . STORY_ID);
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 25,
    ]);

    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $t->expectInvalid('GET', 'GetProgress.php?storyId=99999999');
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => 99999999,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 25,
    ]);

    $t->expectInvalid('POST', 'GetProgress.php?storyId=' . STORY_ID, ['storyId' => STORY_ID]);
    $t->expectInvalid('GET', 'SaveProgress.php');
    $t->expectInvalid('GET', 'GetProgress.php');
    $t->expectInvalid('GET', 'GetProgress.php?storyId=invalid');
    $t->expectInvalid('GET', 'GetProgress.php?storyId=' . STORY_ID . '&action=unknown');
    $t->expectInvalid('POST', 'SaveProgress.php?action=unknown', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 25,
    ]);
    $t->expectInvalid('POST', 'SaveProgress.php');
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 25,
        'unexpected' => 'value',
    ]);
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => 0,
        'scrollPercentage' => 25,
    ]);
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => 99999999,
        'scrollPercentage' => 25,
    ]);
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => -1,
    ]);
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 101,
    ]);
    $t->expectInvalid('POST', 'SaveProgress.php', [
        'storyId' => STORY_ID,
        'chapterId' => CHAPTER_ID,
        'scrollPercentage' => 'not-a-number',
    ]);
}, new ProgressTestRunner($client, $backend, $testing), $client);

testSendResults($results);
