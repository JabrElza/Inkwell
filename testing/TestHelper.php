<?php

declare(strict_types=1);

function testUrls(): array
{
    $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
    $host = $_SERVER['HTTP_HOST'] ?? 'localhost';
    $scriptDir = rtrim(str_replace('\\', '/', dirname(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/')), '/');
    $rootDir = str_replace('\\', '/', dirname($scriptDir));
    $rootDir = $rootDir === '/' || $rootDir === '.' ? '' : rtrim($rootDir, '/');
    $baseUrl = $scheme . '://' . $host . $rootDir;

    return [
        'backend' => $baseUrl . '/backend/',
        'testing' => $baseUrl . '/testing/',
    ];
}

function testSetJsonHeaders(): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
}

function testRequireGetMethod(): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'GET') {
        return;
    }

    http_response_code(405);
    header('Allow: GET');
    testSetJsonHeaders();
    echo json_encode(['success' => false, 'error' => 'Method not allowed, use GET']);
    exit;
}

function testRequireDeveloperHost(): void
{
    $hostHeader = (string)($_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? 'localhost');
    if (testIsDeveloperHost($hostHeader)) {
        return;
    }

    http_response_code(403);
    testSetJsonHeaders();
    echo json_encode(['success' => false, 'error' => 'Developer tests may only run locally or on aptitude']);
    exit;
}

function testIsDeveloperHost(string $hostHeader): bool
{
    $host = strtolower(trim((string)(parse_url('http://' . $hostHeader, PHP_URL_HOST) ?: ''), '[]'));
    $isLocal = in_array($host, ['localhost', '127.0.0.1', '::1'], true)
        || str_ends_with($host, '.localhost');
    $isAptitude = $host === 'aptitude.cse.buffalo.edu'
        || str_ends_with($host, '.aptitude.cse.buffalo.edu');

    return $isLocal || $isAptitude;
}

function testSendResults(array $results): never
{
    testSetJsonHeaders();
    echo json_encode([
        'success' => array_reduce($results, static fn(bool $ok, array $result): bool => $ok && $result['passed'], true),
        'results' => $results,
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    exit;
}

/** Holds session cookies between requests, as a browser would. */
class TestClient
{
    private array $cookies = [];

    public function request(
        string $method,
        string $url,
        array $form = [],
        ?array $json = null,
        array $extraHeaders = []
    ): string {
        $headers = ['Accept: application/json'];
        if ($this->needsCsrfToken($method, $url) && !$this->hasHeader($extraHeaders, 'X-CSRF-Token')) {
            $token = $this->fetchCsrfToken($url);
            if ($token !== null) {
                $extraHeaders[] = 'X-CSRF-Token: ' . $token;
            }
        }
        if ($this->cookies !== []) {
            $pairs = [];
            foreach ($this->cookies as $name => $value) {
                $pairs[] = $name . '=' . $value;
            }
            $headers[] = 'Cookie: ' . implode('; ', $pairs);
        }
        foreach ($extraHeaders as $header) {
            $headers[] = $header;
        }

        $options = ['method' => $method, 'ignore_errors' => true, 'timeout' => 20];
        if ($json !== null) {
            $headers[] = 'Content-Type: application/json';
            $options['content'] = json_encode($json, JSON_THROW_ON_ERROR);
        } elseif ($form !== []) {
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

    /** State-changing backend calls made with a login cookie must carry the CSRF token (see backend/Auth.php). */
    private function needsCsrfToken(string $method, string $url): bool
    {
        if ($this->cookies === [] || in_array(strtoupper($method), ['GET', 'HEAD', 'OPTIONS'], true)) {
            return false;
        }
        $path = (string)parse_url($url, PHP_URL_PATH);

        return str_contains($path, '/backend/') && basename($path) !== 'GetCsrfToken.php';
    }

    private function hasHeader(array $headers, string $name): bool
    {
        foreach ($headers as $header) {
            if (stripos($header, $name . ':') === 0) {
                return true;
            }
        }

        return false;
    }

    private function fetchCsrfToken(string $url): ?string
    {
        $endpoint = substr($url, 0, (int)strrpos($url, '/') + 1) . 'GetCsrfToken.php';
        $response = json_decode($this->request('GET', $endpoint), true);
        $token = is_array($response) ? ($response['csrfToken'] ?? null) : null;

        return is_string($token) && $token !== '' ? $token : null;
    }
}

class TestRunner
{
    public array $steps = [];

    public function __construct(
        protected TestClient $client,
        protected string $backend,
        protected string $testing = ''
    ) {
    }

    public function check(string $request, mixed $expected, mixed $actual): void
    {
        $this->steps[] = [
            'passed' => $actual === $expected,
            'request' => $request,
            'expected' => $expected,
            'actual' => $actual,
        ];
    }

    public function login(string $email, string $password): string
    {
        $this->client->clearCookies();
        return $this->client->request(
            'POST',
            $this->backend . 'SignIn.php',
            ['email' => $email, 'password' => $password]
        );
    }

    public function logout(): void
    {
        $this->client->request('POST', $this->backend . 'Logout.php');
        $this->client->clearCookies();
    }

    public function expect(string $method, string $endpoint, array $expected): void
    {
        $raw = $this->client->request($method, $this->backend . $endpoint);
        $actual = json_decode($raw, true);
        $this->check(
            $method . ' ' . $endpoint,
            $expected,
            is_array($actual) ? $actual : $raw
        );
    }
}

function runTest(string $name, callable $body, TestRunner $runner, TestClient $client): array
{
    try {
        $body($runner);
    } catch (Throwable $exception) {
        $runner->steps[] = [
            'passed' => false,
            'request' => 'exception',
            'expected' => null,
            'actual' => $exception->getMessage(),
        ];
    }
    $client->clearCookies();

    return [
        'passed' => array_reduce($runner->steps, static fn(bool $ok, array $step): bool => $ok && $step['passed'], true),
        'test' => $name,
        'steps' => $runner->steps,
    ];
}
