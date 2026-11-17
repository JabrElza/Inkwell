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
        fail(401, 'Authentication required');
    }

    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        fail(400, 'Invalid JSON request body');
    }

    $recipientUsername = trim((string)($input['recipientUsername'] ?? ''));
    $messageText = trim((string)($input['messageText'] ?? ''));

    if ($recipientUsername === '') {
        fail(400, 'Recipient username is required');
    }
    if ($messageText === '') {
        fail(400, 'Message cannot be empty');
    }
    if (mb_strlen($messageText) > 2000) {
        fail(400, 'Message must be 2000 characters or fewer');
    }

    $statement = $database->prepare('SELECT uuid, username FROM users WHERE username = :username');
    $statement->execute([':username' => $recipientUsername]);
    $recipient = $statement->fetch();
    if (!$recipient) {
        fail(404, 'Recipient not found');
    }
    if ($recipient['uuid'] === $user['uuid']) {
        fail(400, 'You cannot message yourself');
    }

    $database->exec(
        'CREATE TABLE IF NOT EXISTS messages (
            messageId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            senderUuid CHAR(36) NOT NULL,
            recipientUuid CHAR(36) NOT NULL,
            messageText TEXT NOT NULL,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            readByRecipient BOOLEAN NOT NULL DEFAULT FALSE,
            INDEX messages_sender_idx (senderUuid),
            INDEX messages_recipient_idx (recipientUuid)
        ) ENGINE=InnoDB'
    );

    $statement = $database->prepare(
        'INSERT INTO messages (senderUuid, recipientUuid, messageText)
         VALUES (:senderUuid, :recipientUuid, :messageText)'
    );
    $statement->execute([
        ':senderUuid' => $user['uuid'],
        ':recipientUuid' => $recipient['uuid'],
        ':messageText' => $messageText,
    ]);

    http_response_code(201);
    echo json_encode([
        'success' => true,
        'message' => [
            'messageId' => (int)$database->lastInsertId(),
            'senderUsername' => $user['username'],
            'recipientUsername' => $recipient['username'],
            'messageText' => $messageText,
            'readByRecipient' => false,
        ],
    ]);
} catch (Throwable $exception) {
    error_log('Send message error: ' . $exception->getMessage());
    fail(500, 'Unable to send message');
}