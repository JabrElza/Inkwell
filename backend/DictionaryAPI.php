<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

function dictionaryApiResponse(array $body, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

// Calls Merriam-Webster and returns the raw response text, or null if the call failed.
function fetchRawDictionaryResponse(string $word, string $apiKey): ?string
{
    $url = 'https://www.dictionaryapi.com/api/v3/references/collegiate/json/'
        . rawurlencode($word) . '?key=' . rawurlencode($apiKey);

    if (function_exists('curl_init')) {
        $curl = curl_init($url);
        curl_setopt($curl, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($curl, CURLOPT_TIMEOUT, 8);
        $body = curl_exec($curl);
        $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
        curl_close($curl);
        return ($body !== false && $status === 200) ? (string)$body : null;
    }

    $context = stream_context_create(['http' => ['timeout' => 8, 'ignore_errors' => true]]);
    $body = @file_get_contents($url, false, $context);
    return $body === false ? null : $body;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    dictionaryApiResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        dictionaryApiResponse(['success' => false, 'error' => 'Not signed in'], 401);
    }

    $word = trim((string)($_GET['q'] ?? ''));
    if ($word === '' || strlen($word) > 200) {
        dictionaryApiResponse(['success' => false, 'error' => 'A word to look up is required'], 400);
    }

    $keyPath = __DIR__ . '/dictionaryKey.local.php';
    if (!file_exists($keyPath)) {
        error_log('DictionaryAPI error: missing key file');
        dictionaryApiResponse(['success' => false, 'error' => 'Dictionary is not available'], 500);
    }
    $apiKey = (string)require $keyPath;

    $raw = fetchRawDictionaryResponse($word, $apiKey);
    if ($raw === null) {
        dictionaryApiResponse(['success' => false, 'error' => 'Dictionary is not available'], 502);
    }

    echo $raw;
} catch (Throwable $exception) {
    error_log('DictionaryAPI error: ' . $exception->getMessage());
    dictionaryApiResponse(['success' => false, 'error' => 'Unable to look up the word'], 500);
}