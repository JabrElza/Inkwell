<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

const DICTIONARY_MAX_DEFINITIONS = 10;

function dictionaryDefinitionResponse(array $body, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

// Calls Merriam-Webster and returns the raw response text, or null if the call failed.
function fetchDictionaryEntries(string $word, string $apiKey): ?string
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

// Turns the Merriam-Webster response into a plain list of definition lines.
// A misspelled or made-up word comes back as a list of suggestion strings, which gives no definitions.
function collectDefinitions(array $entries, string $word): array
{
    $matching = [];
    $others = [];
    foreach ($entries as $entry) {
        if (!is_array($entry) || !isset($entry['shortdef']) || !is_array($entry['shortdef'])) {
            continue;
        }
        $entryId = strtolower(explode(':', (string)($entry['meta']['id'] ?? ''))[0]);
        if ($entryId === strtolower($word)) {
            $matching[] = $entry;
        } else {
            $others[] = $entry;
        }
    }

    // Prefer entries for the exact word; fall back to related forms (e.g. "running" -> "run").
    $chosen = $matching !== [] ? $matching : $others;

    $definitions = [];
    foreach ($chosen as $entry) {
        foreach ($entry['shortdef'] as $line) {
            $line = trim((string)$line);
            if ($line !== '') {
                $definitions[] = $line;
            }
        }
    }

    return array_slice($definitions, 0, DICTIONARY_MAX_DEFINITIONS);
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    dictionaryDefinitionResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        dictionaryDefinitionResponse(['success' => false, 'error' => 'Not signed in'], 401);
    }

    $word = trim((string)($_GET['q'] ?? ''));
    if ($word === '' || strlen($word) > 200) {
        dictionaryDefinitionResponse(['success' => false, 'error' => 'A word to look up is required'], 400);
    }

    $keyPath = __DIR__ . '/dictionaryKey.local.php';
    if (!file_exists($keyPath)) {
        error_log('DictionaryDefinition error: missing key file');
        dictionaryDefinitionResponse(['success' => false, 'error' => 'Dictionary is not available'], 500);
    }
    $apiKey = (string)require $keyPath;

    $raw = fetchDictionaryEntries($word, $apiKey);
    if ($raw === null) {
        dictionaryDefinitionResponse(['success' => false, 'error' => 'Dictionary is not available'], 502);
    }

    $entries = json_decode($raw, true);
    if (!is_array($entries)) {
        dictionaryDefinitionResponse(['success' => false, 'error' => 'Dictionary is not available'], 502);
    }

    $definitions = collectDefinitions($entries, $word);
    if ($definitions === []) {
        dictionaryDefinitionResponse(['success' => false, 'error' => 'Word not found'], 404);
    }

    dictionaryDefinitionResponse(['success' => true, 'definitions' => $definitions]);
} catch (Throwable $exception) {
    error_log('DictionaryDefinition error: ' . $exception->getMessage());
    dictionaryDefinitionResponse(['success' => false, 'error' => 'Unable to look up the word'], 500);
}