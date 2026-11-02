<?php

declare(strict_types=1);
require_once __DIR__ . '/GroupMessaging.php';

groupMessagingRun('GET', 'Unable to load group messages', function (PDO $database, array $user): array {
    $id = groupMessagingId($_GET['conversationId'] ?? null);
    groupMessagingRequireMember($database, $id, $user['uuid']);
    $statement = $database->prepare(
        'SELECT m.messageId, u.username AS senderUsername, m.messageText, m.createdAt
         FROM groupMessages m
         JOIN users u ON u.uuid = m.senderUuid
         WHERE m.conversationId = :id
         ORDER BY m.messageId ASC'
    );
    $statement->execute([':id' => $id]);
    $messages = [];
    foreach ($statement->fetchAll() as $row) {
        $row['messageId'] = (string)$row['messageId'];
        $messages[] = $row;
    }
    return ['messages' => $messages];
});
