<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/LibraryStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if (!in_array($method, ['GET', 'POST'], true)) {
    header('Allow: GET, POST');
    libraryResponse(405, [
        'success' => false,
        'error' => 'Method not allowed',
    ]);
}

if ($method === 'POST') {
    requireCsrfToken();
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

    if ($method === 'GET') {
        if (array_diff(array_keys($_GET), ['library']) !== []) {
            libraryResponse(400, [
                'success' => false,
                'error' => 'Unexpected query parameter',
            ]);
        }
        $requestedOwner = $_GET['library'] ?? null;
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
        exit;
    }

    if (array_diff(array_keys($_GET), ['action']) !== [] || !isset($_GET['action'])) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'A valid library action is required',
        ]);
    }
    if (!is_string($_GET['action'])) {
        libraryResponse(400, [
            'success' => false,
            'error' => 'visibility must be public or private',
        ]);
    }

    echo json_encode(updateLibraryVisibility(
        $database,
        $user['uuid'],
        $_GET['action']
    ));
} catch (Throwable $exception) {
    error_log('User library error: ' . $exception->getMessage());
    libraryResponse(500, [
        'success' => false,
        'error' => 'Unable to process library request',
    ]);
}
