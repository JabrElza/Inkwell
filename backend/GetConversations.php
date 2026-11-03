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

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        fail(401, 'Authentication required');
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
        'SELECT m.messageId, m.senderUuid, m.recipientUuid, m.messageText, m.createdAt, m.readByRecipient,
                u.username AS otherUsername
         FROM messages m
         JOIN users u ON u.uuid = IF(m.senderUuid = :me, m.recipientUuid, m.senderUuid)
         WHERE m.senderUuid = :me2 OR m.recipientUuid = :me3
         ORDER BY m.createdAt DESC, m.messageId DESC'
    );
    $statement->execute([
        ':me' => $user['uuid'],
        ':me2' => $user['uuid'],
        ':me3' => $user['uuid'],
    ]);

    // Rows are newest first, so the first row seen for each person is the latest message.
    $conversations = [];
    foreach ($statement->fetchAll() as $row) {
        $name = $row['otherUsername'];
        if (!isset($conversations[$name])) {
            $conversations[$name] = [
                'username' => $name,
                'lastMessageText' => $row['messageText'],
                'lastMessageAt' => $row['createdAt'],
                'lastMessageFromMe' => $row['senderUuid'] === $user['uuid'],
                'unreadCount' => 0,
            ];
        }
        if ($row['recipientUuid'] === $user['uuid'] && !(bool)$row['readByRecipient']) {
            $conversations[$name]['unreadCount']++;
        }
    }

    echo json_encode(['success' => true, 'conversations' => array_values($conversations)]);
} catch (Throwable $exception) {
    error_log('Get conversations error: ' . $exception->getMessage());
    fail(500, 'Unable to load conversations');
}