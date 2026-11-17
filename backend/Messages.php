<?php
declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

function messagesFail(int $code, string $message): void
{
    http_response_code($code);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
    require __DIR__ . '/SendMessage.php';
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    messagesFail(405, 'Method not allowed');
}

$otherUsername = trim((string)($_GET['username'] ?? ''));
if ($otherUsername === '') {
    messagesFail(400, 'Username is required');
}

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        messagesFail(401, 'Authentication required');
    }

    $statement = $database->prepare('SELECT uuid, username FROM users WHERE username = :username');
    $statement->execute([':username' => $otherUsername]);
    $other = $statement->fetch();
    if (!$other) {
        messagesFail(404, 'User not found');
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
        'UPDATE messages
         SET readByRecipient = TRUE
         WHERE senderUuid = :senderUuid
           AND recipientUuid = :recipientUuid
           AND readByRecipient = FALSE'
    );
    $statement->execute([
        ':senderUuid' => $other['uuid'],
        ':recipientUuid' => $user['uuid'],
    ]);

    $statement = $database->prepare(
        'SELECT m.messageId, m.senderUuid, m.messageText, m.createdAt, m.readByRecipient
         FROM messages m
         WHERE (m.senderUuid = :me AND m.recipientUuid = :other)
            OR (m.senderUuid = :other2 AND m.recipientUuid = :me2)
         ORDER BY m.createdAt ASC, m.messageId ASC'
    );
    $statement->execute([
        ':me' => $user['uuid'],
        ':other' => $other['uuid'],
        ':other2' => $other['uuid'],
        ':me2' => $user['uuid'],
    ]);

    $messages = [];
    foreach ($statement->fetchAll() as $row) {
        $messages[] = [
            'messageId' => (int)$row['messageId'],
            'senderUsername' => $row['senderUuid'] === $user['uuid'] ? $user['username'] : $other['username'],
            'recipientUsername' => $row['senderUuid'] === $user['uuid'] ? $other['username'] : $user['username'],
            'messageText' => $row['messageText'],
            'createdAt' => $row['createdAt'],
            'readByRecipient' => (bool)$row['readByRecipient'],
        ];
    }

    echo json_encode(['success' => true, 'username' => $other['username'], 'messages' => $messages]);
} catch (Throwable $exception) {
    error_log('Messages error: ' . $exception->getMessage());
    messagesFail(500, 'Unable to load messages');
}