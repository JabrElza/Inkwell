<?php

declare(strict_types=1);
require_once __DIR__ . '/GroupMessaging.php';

groupMessagingRun('POST', 'Unable to send group message', function (PDO $database, array $user): array {
    $input = groupMessagingInput();
    $id = groupMessagingId($input['conversationId'] ?? null);
    $text = groupMessagingText($input['messageText'] ?? null);
    $database->beginTransaction();
    groupMessagingRequireMember($database, $id, $user['uuid']);
    return ['message' => groupMessagingInsert($database, $id, $user, $text)];
});
