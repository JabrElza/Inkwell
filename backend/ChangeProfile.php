<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json');

function fail(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fail(405, 'Method not allowed');
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        fail(401, 'Not signed in');
    }

    $hasDescription = isset($_POST['description']) && is_string($_POST['description']);
    $hasEmail = isset($_POST['email']) && is_string($_POST['email']);

    if (!$hasDescription && !$hasEmail) {
        fail(400, 'Nothing to update');
    }

    $email = $hasEmail ? trim($_POST['email']) : null;
    if ($hasEmail && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail(400, 'A valid email address is required');
    }

    $database->beginTransaction();

    if ($hasEmail) {
        $statement = $database->prepare(
            'SELECT uuid FROM users WHERE email = :email AND uuid <> :uuid LIMIT 1'
        );
        $statement->execute([':email' => $email, ':uuid' => $user['uuid']]);
        if ($statement->fetch() !== false) {
            $database->rollBack();
            fail(409, 'Email address is already in use');
        }

        $statement = $database->prepare('UPDATE users SET email = :email WHERE uuid = :uuid');
        $statement->execute([':email' => $email, ':uuid' => $user['uuid']]);
    }

    if ($hasDescription) {
        $description = trim($_POST['description']);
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
    }

    $database->commit();
    echo json_encode(['success' => true]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log('ChangeProfile error: ' . $exception->getMessage());
    fail(500, 'Unable to update profile');
}