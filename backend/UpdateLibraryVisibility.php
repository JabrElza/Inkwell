<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/LibraryStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    libraryResponse(405, [
        'success' => false,
        'error' => 'Method not allowed',
    ]);
}

requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        libraryResponse(401, [
            'success' => false,
            'error' => 'Authentication required',
        ]);
    }

    $input = libraryJsonInput();
    if (array_diff(array_keys($input), ['visibility']) !== [] || $_GET !== []) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'Unexpected request parameter',
        ]);
    }
    if (!isset($input['visibility']) || !is_string($input['visibility'])) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'visibility must be public or private',
        ]);
    }

    echo json_encode(updateLibraryVisibility(
        $database,
        $user['uuid'],
        $input['visibility']
    ));
} catch (Throwable $exception) {
    error_log('Update library visibility error: ' . $exception->getMessage());
    libraryResponse(500, [
        'success' => false,
        'error' => 'Unable to update library visibility',
    ]);
}
