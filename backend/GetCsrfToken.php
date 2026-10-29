<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

function fail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    fail(405, 'Method not allowed');
}

try {
    $user = findSessionUser(getDatabaseConnection(), getSessionToken());
    if ($user === null) {
        fail(401, 'Authentication required');
    }

    echo json_encode(['success' => true, 'csrfToken' => getCsrfToken(getSessionToken())]);
} catch (Throwable $exception) {
    error_log('Get CSRF token error: ' . $exception->getMessage());
    fail(500, 'Unable to create token');
}