<?php

declare(strict_types=1);
require_once __DIR__ . '/GroupMessaging.php';

groupMessagingRun('POST', 'Unable to create group conversation', function (PDO $database, array $user): array {
    $input = groupMessagingInput();
    $text = groupMessagingText($input['messageText'] ?? null);
    $names = $input['recipientUsernames'] ?? null;
    if (!is_array($names)) {
        groupMessagingReject(400, 'recipientUsernames must be an array');
    }

    // Resolve with the users table's collation, then deduplicate by UUID.
    // This also handles different case/accent spellings of the same username.
    $lookup = $database->prepare('SELECT uuid, username FROM users WHERE username = :username');
    $recipients = [];
    foreach ($names as $name) {
        if (!is_string($name) || groupMessagingTrim($name) === '') {
            groupMessagingReject(400, 'Each recipient username must be a nonempty string');
        }
        $lookup->execute([':username' => groupMessagingTrim($name)]);
        $matches = $lookup->fetchAll();
        if (count($matches) === 0) {
            groupMessagingReject(404, 'Recipient not found');
        }
        // The supplied users screenshot does not establish a unique username index.
        if (count($matches) !== 1) {
            groupMessagingReject(409, 'Recipient username is ambiguous');
        }
        $recipient = $matches[0];
        if ($recipient['uuid'] === $user['uuid']) {
            groupMessagingReject(400, 'Do not include yourself in recipientUsernames');
        }
        $recipients[$recipient['uuid']] = $recipient['username'];
    }
    if (count($recipients) < 2) {
        groupMessagingReject(400, 'Select at least two different recipients for a group');
    }

    $database->beginTransaction();
    $database->exec('INSERT INTO groupConversations () VALUES ()');
    $id = $database->lastInsertId();
    $insertMember = $database->prepare(
        'INSERT INTO groupConversationMembers (conversationId, userUuid) VALUES (:id, :uuid)'
    );
    $insertMember->execute([':id' => $id, ':uuid' => $user['uuid']]);
    foreach ($recipients as $uuid => $username) {
        $insertMember->execute([':id' => $id, ':uuid' => $uuid]);
    }
    $message = groupMessagingInsert($database, $id, $user, $text);
    return [
        'conversation' => [
            'conversationId' => $id,
            'participantUsernames' => array_merge([$user['username']], array_values($recipients)),
            'lastMessageText' => $message['messageText'],
            'lastMessageAt' => $message['createdAt'],
            'lastMessageFromMe' => true,
        ],
        'message' => $message,
    ];
});
