<?php
declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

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

$query = trim((string)($_GET['query'] ?? ''));
if (mb_strlen($query) > 100) {
    fail(400, 'Search text must be 100 characters or fewer');
}

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        fail(401, 'Authentication required');
    }

    if ($query === '') {
        echo json_encode(['success' => true, 'users' => []]);
        exit;
    }

    // Treat %, _ and \ typed by the user as plain characters, not wildcards.
    $escaped = addcslashes($query, '%_\\');

    $statement = $database->prepare(
        'SELECT users.username
         FROM users
         LEFT JOIN profiles ON profiles.uuid = users.uuid
         WHERE users.username LIKE :contains ESCAPE \'\\\\\'
           AND users.uuid <> :me
           AND COALESCE(profiles.isHidden, 0) = 0
         ORDER BY (users.username LIKE :prefix ESCAPE \'\\\\\') DESC, users.username ASC
         LIMIT 8'
    );
    $statement->execute([
        ':contains' => '%' . $escaped . '%',
        ':prefix' => $escaped . '%',
        ':me' => $user['uuid'],
    ]);

    $users = [];
    foreach ($statement->fetchAll() as $row) {
        $users[] = ['username' => $row['username']];
    }

    echo json_encode(['success' => true, 'users' => $users]);
} catch (Throwable $exception) {
    error_log('Search users error: ' . $exception->getMessage());
    fail(500, 'Unable to search users');
}