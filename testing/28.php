<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/TestHelper.php';

testRequireGetMethod();
testSetJsonHeaders();

$test = $_GET['test'] ?? '';
if (!in_array($test, ['1', '2'], true)) {
    http_response_code(400);
    echo json_encode(['success' => false, 'error' => 'test must be 1 or 2']);
    exit;
}

try {
    $database = getDatabaseConnection();
    $findUser = $database->prepare('SELECT uuid FROM users WHERE username = :username LIMIT 1');
    $users = [];
    foreach (['Kathy', 'Nichole', 'Sprint2Tester'] as $username) {
        if ($test === '1' && $username === 'Sprint2Tester') {
            continue;
        }
        $findUser->execute([':username' => $username]);
        $uuid = $findUser->fetchColumn();
        if ($uuid === false) {
            throw new RuntimeException('Required test user not found: ' . $username);
        }
        $users[$username] = (string)$uuid;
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

    $database->beginTransaction();
    if ($test === '1') {
        $delete = $database->prepare(
            'DELETE FROM messages
             WHERE senderUuid IN (:kathySender, :nicholeSender)
                OR recipientUuid IN (:kathyRecipient, :nicholeRecipient)'
        );
        $delete->execute([
            ':kathySender' => $users['Kathy'],
            ':nicholeSender' => $users['Nichole'],
            ':kathyRecipient' => $users['Kathy'],
            ':nicholeRecipient' => $users['Nichole'],
        ]);
        $insert = $database->prepare(
            'INSERT INTO messages (senderUuid, recipientUuid, messageText, readByRecipient)
             VALUES (:senderUuid, :recipientUuid, :messageText, TRUE)'
        );
        $insert->execute([
            ':senderUuid' => $users['Kathy'],
            ':recipientUuid' => $users['Nichole'],
            ':messageText' => 'Test conversation setup',
        ]);
    } else {
        $delete = $database->prepare(
            'DELETE FROM messages WHERE senderUuid = :senderUuid OR recipientUuid = :recipientUuid'
        );
        $delete->execute([
            ':senderUuid' => $users['Kathy'],
            ':recipientUuid' => $users['Kathy'],
        ]);

        $insert = $database->prepare(
            'INSERT INTO messages (senderUuid, recipientUuid, messageText, readByRecipient)
             VALUES (:senderUuid, :recipientUuid, :messageText, FALSE)'
        );
        for ($index = 1; $index <= 8; $index++) {
            $insert->execute([
                ':senderUuid' => $users['Nichole'],
                ':recipientUuid' => $users['Kathy'],
                ':messageText' => 'Unread Nichole message ' . $index,
            ]);
        }
        for ($index = 1; $index <= 2; $index++) {
            $insert->execute([
                ':senderUuid' => $users['Sprint2Tester'],
                ':recipientUuid' => $users['Kathy'],
                ':messageText' => 'Unread Sprint2Tester message ' . $index,
            ]);
        }
    }
    $database->commit();

    echo json_encode(['success' => true, 'test' => (int)$test]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log('Message test setup error: ' . $exception->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Unable to set up message test']);
}
