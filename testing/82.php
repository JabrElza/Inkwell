<?php

declare(strict_types=1);

// Runs the six tests in Tests.txt over HTTP against this deployment's backend.
// Expects the data created by Sprint3Init.php (Kathy follows Nichole; Nichole has one story).

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    http_response_code(405);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'error' => 'Method not allowed, use GET']);
    exit;
}

$scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
$host = $_SERVER['HTTP_HOST'] ?? 'localhost';
$scriptDir = rtrim(str_replace('\\', '/', dirname(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/')), '/');
$backend = $scheme . '://' . $host . rtrim(dirname($scriptDir), '/') . '/backend/';

const KATHY_EMAIL = 'katherine@oortcloud.com';
const KATHY_PASSWORD = 'mechalily';
const NICHOLE_EMAIL = 'mail@mail.uk';
const NICHOLE_PASSWORD = 'password';

/** Holds the session cookie the way a browser would between requests. */
final class Client
{
    private array $cookies = [];

    public function request(string $method, string $url, array $form = []): string
    {
        $headers = ['Accept: application/json'];
        if ($this->cookies !== []) {
            $pairs = [];
            foreach ($this->cookies as $name => $value) {
                $pairs[] = $name . '=' . $value;
            }
            $headers[] = 'Cookie: ' . implode('; ', $pairs);
        }

        $options = ['method' => $method, 'ignore_errors' => true, 'timeout' => 20];
        if ($form !== []) {
            $headers[] = 'Content-Type: application/x-www-form-urlencoded';
            $options['content'] = http_build_query($form);
        }
        $options['header'] = implode("\r\n", $headers);

        $body = @file_get_contents($url, false, stream_context_create(['http' => $options]));
        foreach ($http_response_header ?? [] as $line) {
            if (stripos($line, 'Set-Cookie:') !== 0) {
                continue;
            }
            $cookie = trim(substr($line, strlen('Set-Cookie:')));
            [$pair] = explode(';', $cookie, 2);
            [$name, $value] = array_pad(explode('=', $pair, 2), 2, '');
            if ($value === '' || stripos($cookie, 'expires=Thu, 01 Jan 1970') !== false) {
                unset($this->cookies[$name]);
            } else {
                $this->cookies[$name] = $value;
            }
        }

        return $body === false ? '' : $body;
    }

    public function clearCookies(): void
    {
        $this->cookies = [];
    }
}

final class Runner
{
    public array $steps = [];

    public function __construct(private Client $client, private string $backend)
    {
    }

    public function login(string $email, string $password): void
    {
        $this->client->clearCookies();
        $this->client->request('POST', $this->backend . 'SignIn.php', ['email' => $email, 'password' => $password]);
    }

    public function logout(): void
    {
        $this->client->request('POST', $this->backend . 'Logout.php');
        $this->client->clearCookies();
    }

    public function expect(string $method, string $query, array $expected): void
    {
        $raw = $this->client->request($method, $this->backend . 'Follow.php' . $query);
        $actual = json_decode($raw, true);
        $this->steps[] = [
            'request' => $method . ' Follow.php' . $query,
            'expected' => $expected,
            'actual' => is_array($actual) ? $actual : $raw,
            'passed' => $actual === $expected,
        ];
    }
}

function runTest(string $name, callable $body, Client $client, string $backend): array
{
    $runner = new Runner($client, $backend);
    try {
        $body($runner);
    } catch (Throwable $exception) {
        $runner->steps[] = ['request' => 'exception', 'expected' => null, 'actual' => $exception->getMessage(), 'passed' => false];
    }
    $client->clearCookies();

    return [
        'test' => $name,
        'passed' => array_reduce($runner->steps, static fn(bool $ok, array $s): bool => $ok && $s['passed'], true),
        'steps' => $runner->steps,
    ];
}

$client = new Client();
$results = [];

$results[] = runTest('Test 1: Kathy follows Nichole but not vice versa', static function (Runner $t): void {
    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $t->expect('GET', '?target_username=Nichole', ['success' => true, 'following' => true]);
    $t->expect('GET', '?followers_of=Kathy', ['success' => true, 'followers_of' => []]);
    $t->expect('GET', '?followed_by=Kathy', ['success' => true, 'followed_by' => ['Nichole']]);
    $t->logout();
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('GET', '?target_username=Kathy', ['success' => true, 'following' => false]);
    $t->expect('GET', '?followers_of=Nichole', ['success' => true, 'followers_of' => ['Kathy']]);
    $t->expect('GET', '?followed_by=Nichole', ['success' => true, 'followed_by' => []]);
}, $client, $backend);

$results[] = runTest('Test 2: Following and unfollowing happy path', static function (Runner $t): void {
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('GET', '?target_username=Kathy', ['success' => true, 'following' => false]);
    $t->expect('POST', '?target_username=Kathy&action=follow', ['success' => true, 'following' => true]);
    $t->expect('GET', '?target_username=Kathy', ['success' => true, 'following' => true]);
    $t->expect('POST', '?target_username=Kathy&action=unfollow', ['success' => true, 'following' => false]);
    $t->expect('GET', '?target_username=Kathy', ['success' => true, 'following' => false]);
}, $client, $backend);

$results[] = runTest('Test 3: Story retrieval happy path', static function (Runner $t): void {
    $t->login(KATHY_EMAIL, KATHY_PASSWORD);
    $t->expect('GET', '?follow_feed=Kathy', ['success' => true, 'follow_feed' => ['The Tragedy of the Clinics']]);
    $t->expect('POST', '?target_username=Nichole&action=unfollow', ['success' => true, 'following' => false]);
    $t->expect('GET', '?follow_feed=Kathy', ['success' => true, 'follow_feed' => []]);
    $t->expect('POST', '?target_username=Nichole&action=follow', ['success' => true, 'following' => true]);
    $t->expect('GET', '?follow_feed=Kathy', ['success' => true, 'follow_feed' => ['The Tragedy of the Clinics']]);
}, $client, $backend);

$results[] = runTest('Test 4: Invalid endpoint accesses', static function (Runner $t): void {
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('TRACE', '?target_username=Kathy', ['success' => false, 'error' => 'Method not allowed, use GET or POST']);
    $t->expect('POST', '', ['success' => false, 'error' => 'Undefined query']);
    $t->expect('GET', '?target_relationship=Mutual', ['success' => false, 'error' => 'Undefined query']);
    $t->expect('GET', '?target_username=UNDEFIENDUNDEFNIEJFNIJAEIENIAENFJI2938293483095um3vrohv3w9rhi4', ['success' => false, 'error' => 'Cannot retrieve username']);
    $t->expect('GET', '?followed_by=iufhiwe7rywinvr7vywneurfy47ry4ivurwvw4rv4', ['success' => false, 'error' => 'Cannot retrieve username']);
    $t->expect('GET', '?followed_by=w00w00ww0ww010291209', ['success' => false, 'error' => 'Cannot retrieve username']);
}, $client, $backend);

$results[] = runTest('Test 5: Invalid actions', static function (Runner $t): void {
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('POST', '?target_username=Kathy&action=castigate', ['success' => false, 'error' => 'Undefined action']);
    $t->expect('POST', '?target_username=Nichole&action=follow', ['success' => false, 'error' => 'Cannot follow yourself']);
    $t->expect('POST', '?target_username=Nichole&action=unfollow', ['success' => false, 'error' => 'Cannot follow yourself']);
    $t->expect('POST', '?target_username=Kathy&action=unfollow', ['success' => false, 'error' => 'Not following this user']);
    $t->expect('POST', '?target_username=Kathy&action=follow', ['success' => true, 'following' => true]);
    $t->expect('POST', '?target_username=Kathy&action=follow', ['success' => false, 'error' => 'Already following this user']);
    $t->expect('POST', '?target_username=Kathy&action=unfollow', ['success' => true, 'following' => false]);
}, $client, $backend);

$results[] = runTest('Test 6: Unauthorized accesses', static function (Runner $t): void {
    $t->expect('GET', '?target_username=Kathy', ['success' => false, 'error' => 'Not logged in']);
    $t->login(NICHOLE_EMAIL, NICHOLE_PASSWORD);
    $t->expect('GET', '?followed_by=Kathy', ['success' => false, 'error' => 'Cannot access data for other users']);
    $t->expect('GET', '?followers_of=Kathy', ['success' => false, 'error' => 'Cannot access data for other users']);
    $t->expect('GET', '?follow_feed=Kathy', ['success' => false, 'error' => 'Cannot access data for other users']);
}, $client, $backend);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
echo json_encode([
    'success' => array_reduce($results, static fn(bool $ok, array $r): bool => $ok && $r['passed'], true),
    'results' => $results,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
