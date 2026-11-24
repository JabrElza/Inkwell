<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/LibraryStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    libraryResponse(405, [
        'success' => false,
        'error' => 'Method not allowed',
    ]);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        libraryResponse(401, [
            'success' => false,
            'error' => 'Authentication required',
        ]);
    }

    if (array_diff(array_keys($_GET), ['library', 'username']) !== []) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'Unexpected query parameter',
        ]);
    }
    if (isset($_GET['library'], $_GET['username'])) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'Specify either library or username',
        ]);
    }

    $requestedOwner = $_GET['library'] ?? $_GET['username'] ?? null;
    if ($requestedOwner !== null && (
        !is_string($requestedOwner) || trim($requestedOwner) === ''
    )) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'Library owner is required',
        ]);
    }

    echo json_encode(getLibrary(
        $database,
        $user['uuid'],
        $requestedOwner === null ? null : trim($requestedOwner)
    ));
} catch (Throwable $exception) {
    error_log('Get library error: ' . $exception->getMessage());
    libraryResponse(500, [
        'success' => false,
        'error' => 'Unable to retrieve library',
    ]);
}
