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
    $hasPrivacy = array_key_exists('hidden', $_POST) || array_key_exists('isHidden', $_POST);

    if (!$hasDescription && !$hasEmail && !$hasPrivacy) {
        fail(400, 'Nothing to update');
    }

    $email = $hasEmail ? trim($_POST['email']) : null;
    if ($hasEmail && !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        fail(400, 'A valid email address is required');
    }

    $isHidden = null;
    if ($hasPrivacy) {
        $privacyValue = $_POST['hidden'] ?? $_POST['isHidden'];
        if (!is_string($privacyValue) || !in_array($privacyValue, ['0', '1'], true)) {
            fail(400, 'isHidden must be 0 or 1');
        }
        $isHidden = (int)$privacyValue;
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

    if ($hasPrivacy) {
        $statement = $database->prepare(
            'INSERT INTO profiles (uuid, isHidden) VALUES (:uuid, :isHidden)
             ON DUPLICATE KEY UPDATE isHidden = :newIsHidden'
        );
        $statement->execute([
            ':uuid' => $user['uuid'],
            ':isHidden' => $isHidden,
            ':newIsHidden' => $isHidden,
        ]);
    }

    $database->commit();
    echo json_encode(['success' => true] + ($hasPrivacy ? ['hidden' => (bool)$isHidden, 'isHidden' => (bool)$isHidden] : []));
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log('ChangeProfile error: ' . $exception->getMessage());
    fail(500, 'Unable to update profile');
}