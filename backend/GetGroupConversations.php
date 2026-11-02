<?php

declare(strict_types=1);
require_once __DIR__ . '/GroupMessaging.php';

groupMessagingRun('GET', 'Unable to load group conversations', function (PDO $database, array $user): array {
    // Both queries see the same snapshot, including during a concurrent creation/send.
    $database->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    $database->beginTransaction();
    $statement = $database->prepare(
        'SELECT c.conversationId, m.messageText, m.createdAt, m.senderUuid
         FROM groupConversationMembers mine
         JOIN groupConversations c ON c.conversationId = mine.conversationId
         JOIN groupMessages m ON m.messageId = (
             SELECT latest.messageId FROM groupMessages latest
             WHERE latest.conversationId = c.conversationId
             ORDER BY latest.messageId DESC LIMIT 1
         )
         WHERE mine.userUuid = :uuid
         ORDER BY m.createdAt DESC, m.messageId DESC'
    );
    $statement->execute([':uuid' => $user['uuid']]);
    $rows = $statement->fetchAll();

    $statement = $database->prepare(
        'SELECT member.conversationId, u.username
         FROM groupConversationMembers mine
         JOIN groupConversationMembers member ON member.conversationId = mine.conversationId
         JOIN users u ON u.uuid = member.userUuid
         WHERE mine.userUuid = :uuid
         ORDER BY member.conversationId, u.username, u.uuid'
    );
    $statement->execute([':uuid' => $user['uuid']]);
    $participants = [];
    foreach ($statement->fetchAll() as $row) {
        $participants[$row['conversationId']][] = $row['username'];
    }
    $conversations = [];
    foreach ($rows as $row) {
        $conversations[] = [
            'conversationId' => (string)$row['conversationId'],
            'participantUsernames' => $participants[$row['conversationId']] ?? [],
            'lastMessageText' => $row['messageText'],
            'lastMessageAt' => $row['createdAt'],
            'lastMessageFromMe' => $row['senderUuid'] === $user['uuid'],
        ];
    }
    return ['conversations' => $conversations];
});
