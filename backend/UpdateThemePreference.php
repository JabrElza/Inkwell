<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';
require_once __DIR__ . '/ThemePreferenceStorage.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    themePreferenceResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        themePreferenceResponse(['success' => false, 'error' => 'Authentication required'], 401);
    }
    $input = json_decode(file_get_contents('php://input'), true);
    // Reject client-supplied account identifiers; only the session determines ownership.
    if (!is_array($input) || array_diff(array_keys($input), ['themePreference']) !== [] || $_GET !== []) {
        themePreferenceResponse(['success' => false, 'error' => 'Invalid request parameters'], 400);
    }
    $preference = $input['themePreference'] ?? null;
    if (!isValidThemePreference($preference)) {
        themePreferenceResponse(['success' => false, 'error' => 'Invalid theme preference'], 400);
    }
    ensureThemePreferenceColumn($database);
    $statement = $database->prepare('UPDATE users SET themePreference = :preference WHERE uuid = :uuid');
    $statement->execute([':preference' => $preference, ':uuid' => $user['uuid']]);
    themePreferenceResponse(['success' => true, 'themePreference' => $preference]);
} catch (Throwable $exception) {
    error_log('UpdateThemePreference error: ' . $exception->getMessage());
    themePreferenceResponse(['success' => false, 'error' => 'Unable to save theme preference'], 500);
}
