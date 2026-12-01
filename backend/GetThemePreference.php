<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';
require_once __DIR__ . '/ThemePreferenceStorage.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    themePreferenceResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        themePreferenceResponse(['success' => false, 'error' => 'Authentication required'], 401);
    }
    ensureThemePreferenceColumn($database);
    $statement = $database->prepare('SELECT themePreference FROM users WHERE uuid = :uuid');
    $statement->execute([':uuid' => $user['uuid']]);
    $preference = $statement->fetchColumn();
    themePreferenceResponse([
        'success' => true,
        'themePreference' => isValidThemePreference($preference) ? $preference : 'auto',
    ]);
} catch (Throwable $exception) {
    error_log('GetThemePreference error: ' . $exception->getMessage());
    themePreferenceResponse(['success' => false, 'error' => 'Unable to load theme preference'], 500);
}
