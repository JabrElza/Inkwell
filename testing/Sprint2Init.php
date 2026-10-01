<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

const SPRINT_2_EMAIL = 'Sprint2Tester@gmail.com';
const SPRINT_2_USERNAME = 'Sprint2Tester';

try {
    $database = getDatabaseConnection();
    $database->beginTransaction();

    $statement = $database->prepare(
        'SELECT DISTINCT uuid FROM users
         WHERE email = :email OR username = :username'
    );
    $statement->execute([
        ':email' => SPRINT_2_EMAIL,
        ':username' => SPRINT_2_USERNAME,
    ]);
    $existingUuids = $statement->fetchAll(PDO::FETCH_COLUMN);

    foreach ($existingUuids as $existingUuid) {
        $database->prepare('DELETE FROM sessions WHERE uuid = :uuid')
            ->execute([':uuid' => $existingUuid]);
        $database->prepare('DELETE FROM profiles WHERE uuid = :uuid')
            ->execute([':uuid' => $existingUuid]);
        $database->prepare(
            'DELETE FROM chapters
             WHERE storyId IN (SELECT storyId FROM stories WHERE createdBy = :uuid)'
        )->execute([':uuid' => $existingUuid]);
        $database->prepare('DELETE FROM stories WHERE createdBy = :uuid')
            ->execute([':uuid' => $existingUuid]);
        $database->prepare('DELETE FROM users WHERE uuid = :uuid')
            ->execute([':uuid' => $existingUuid]);
    }

    $uuidBytes = random_bytes(16);
    $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
    $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
    $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));

    $passwordHash = password_hash('ItSpr*ntTw0', PASSWORD_DEFAULT);
    if ($passwordHash === false) {
        throw new RuntimeException('Unable to hash test user password');
    }

    $database->prepare(
        'INSERT INTO users (uuid, email, username, password, firstName, lastName)
         VALUES (:uuid, :email, :username, :password, :firstName, :lastName)'
    )->execute([
        ':uuid' => $uuid,
        ':email' => SPRINT_2_EMAIL,
        ':username' => SPRINT_2_USERNAME,
        ':password' => $passwordHash,
        ':firstName' => 'Sprint 2',
        ':lastName' => 'Tester',
    ]);

    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)'
    )->execute([
        ':uuid' => $uuid,
        ':description' => "I graduated from the author school of authoring. i'm good at this.",
    ]);

    $stories = [
        ['The Hollow Crown', 'published'],
        ['Meridian', 'published'],
        ['New story idea', 'draft'],
    ];
    $storyIds = [];
    $insertStory = $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, status)
         VALUES (:createdBy, :storyTitle, :status)'
    );

    foreach ($stories as [$storyTitle, $status]) {
        $insertStory->execute([
            ':createdBy' => $uuid,
            ':storyTitle' => $storyTitle,
            ':status' => $status,
        ]);
        $storyIds[$storyTitle] = (int)$database->lastInsertId();
    }

    $database->prepare(
        'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
    )->execute([
        ':storyId' => $storyIds['The Hollow Crown'],
        ':chapterNum' => 1,
        ':chapterTitle' => 'The Last Morning',
        ':chapterBody' => 'The morning they stripped Mira Vael of her crown, it rained.',
        ':status' => 'published',
    ]);

    $database->commit();
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    error_log('Sprint 2 initializer error: ' . $exception->getMessage());
    sendTextResponse(['success : false']);
}