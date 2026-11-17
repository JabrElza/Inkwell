<?php

declare(strict_types=1);

require_once __DIR__ . '/TestHelper.php';
testRequireGetMethod();
testRequireDeveloperHost();
testSetJsonHeaders();

['backend' => $backend, 'testing' => $testing] = testUrls();

const KATHY_EMAIL = 'katherine@oortcloud.com';
const KATHY_PASSWORD = 'mechalily';
const NICHOLE_EMAIL = 'mail@mail.uk';
const NICHOLE_PASSWORD = 'password';

final class MessageTestRunner extends TestRunner
{
    public function setup(string $test): void
    {
        $response = json_decode($this->client->request('GET', $this->testing . '28.php?test=' . $test), true);
        $this->check('GET 28.php?test=' . $test, true, is_array($response) && ($response['success'] ?? false) === true);
    }

    public function login(string $email, string $password): string
    {
        $response = parent::login($email, $password);
        $this->check('POST SignIn.php', 'success : true', trim($response));
        return $response;
    }

    public function expectUnreadCounts(array $expected): void
    {
        $response = json_decode($this->client->request('GET', $this->backend . 'GetConversations.php'), true);
        $actual = [];
        if (is_array($response) && is_array($response['conversations'] ?? null)) {
            foreach ($response['conversations'] as $conversation) {
                if (isset($conversation['username'])) {
                    $actual[$conversation['username']] = (int)($conversation['unreadCount'] ?? -1);
                }
            }
        }
        ksort($actual);
        ksort($expected);
        $this->check('GET GetConversations.php unreadCount', $expected, $actual);
    }

    public function expectThreadLoaded(string $username): void
    {
        $query = http_build_query(['username' => $username]);
        $response = json_decode($this->client->request('GET', $this->backend . 'Messages.php?' . $query), true);
        $this->check(
            'GET Messages.php?' . $query,
            true,
            is_array($response) && ($response['success'] ?? false) === true && is_array($response['messages'] ?? null)
        );
    }

    public function sendUnreadMessage(string $recipientUsername, string $messageText): void
    {
        $csrf = json_decode($this->client->request('GET', $this->backend . 'GetCsrfToken.php'), true);
        $token = is_array($csrf) ? ($csrf['csrfToken'] ?? null) : null;
        $this->check('GET GetCsrfToken.php', true, is_string($token) && $token !== '');
        if (!is_string($token) || $token === '') {
            return;
        }

        $response = json_decode($this->client->request(
            'POST',
            $this->backend . 'Messages.php',
            [],
            ['recipientUsername' => $recipientUsername, 'messageText' => $messageText],
            ['X-CSRF-Token: ' . $token]
        ), true);
        $this->check(
            'POST Messages.php',
            ['success' => true, 'readByRecipient' => false],
            [
                'success' => is_array($response) && ($response['success'] ?? false) === true,
                'readByRecipient' => is_array($response) ? ($response['message']['readByRecipient'] ?? null) : null,
            ]
        );
    }
}

$client = new TestClient();
$results = [];

$results[] = runTest('New messages are counted as unread', static function (MessageTestRunner $test): void {
    $test->setup('1');
    $test->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $test->expectUnreadCounts(['Kathy' => 0]);
    $test->logout();

    $test->login(KATHY_EMAIL, KATHY_PASSWORD);
    $test->sendUnreadMessage('Nichole', 'Hi');
    $test->logout();

    $test->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $test->expectUnreadCounts(['Kathy' => 1]);
}, new MessageTestRunner($client, $backend, $testing), $client);

$results[] = runTest('Opening a thread marks only its messages read', static function (MessageTestRunner $test): void {
    $test->setup('2');
    $test->login(KATHY_EMAIL, KATHY_PASSWORD);
    $test->expectUnreadCounts(['Nichole' => 8, 'Sprint2Tester' => 2]);
    $test->expectThreadLoaded('Nichole');
    $test->expectUnreadCounts(['Nichole' => 0, 'Sprint2Tester' => 2]);
    $test->expectThreadLoaded('Sprint2Tester');
    $test->expectUnreadCounts(['Nichole' => 0, 'Sprint2Tester' => 0]);
}, new MessageTestRunner($client, $backend, $testing), $client);

testSendResults($results);
