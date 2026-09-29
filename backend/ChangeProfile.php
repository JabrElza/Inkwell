<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['success' => false]);
    exit;
}

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode(['success' => false]);
        exit;
    }

    $description = trim((string)($_POST['description'] ?? ''));

    // Insert a profile row if one doesn't exist yet, otherwise update it.
    $statement = $database->prepare(
        'INSERT INTO profiles (uuid, description)
         VALUES (:uuid, :description)
         ON DUPLICATE KEY UPDATE description = :description2'
    );
    $statement->execute([
        ':uuid' => $user['uuid'],
        ':description' => $description,
        ':description2' => $description,
    ]);

    echo json_encode(['success' => true]);
} catch (Throwable $exception) {
    error_log('ChangeProfile error: ' . $exception->getMessage());
    echo json_encode(['success' => false]);
}