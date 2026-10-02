<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

const SPRINT_2_EMAIL = 'Sprint2Tester@gmail.com';
const SPRINT_2_USERNAME = 'Sprint2Tester';

try {
    $database = getDatabaseConnection();

    $database->exec(
        'CREATE TABLE IF NOT EXISTS users (
            uuid CHAR(36) NOT NULL PRIMARY KEY,
            email VARCHAR(255) NOT NULL UNIQUE,
            username VARCHAR(255) NOT NULL,
            password VARCHAR(255) NOT NULL,
            firstName VARCHAR(255) NOT NULL,
            lastName VARCHAR(255) NOT NULL
        ) ENGINE=InnoDB'
    );

    $database->exec(
        'CREATE TABLE IF NOT EXISTS profiles (
            uuid CHAR(36) NOT NULL PRIMARY KEY,
            description TEXT NULL
        ) ENGINE=InnoDB'
    );

    $database->exec(
        'CREATE TABLE IF NOT EXISTS sessions (
            token_hash CHAR(64) NOT NULL PRIMARY KEY,
            uuid VARCHAR(255) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NOT NULL,
            INDEX sessions_uuid_idx (uuid),
            INDEX sessions_expires_at_idx (expires_at)
        ) ENGINE=InnoDB'
    );

    $database->exec(
        'CREATE TABLE IF NOT EXISTS passwordResets (
            resetId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            uuid CHAR(36) NOT NULL,
            resetToken CHAR(64) NOT NULL UNIQUE,
            used BOOLEAN NOT NULL DEFAULT FALSE,
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expiresAt DATETIME NOT NULL,
            INDEX password_resets_uuid_idx (uuid),
            INDEX password_resets_expiration_idx (expiresAt)
        ) ENGINE=InnoDB'
    );

    $database->exec(
        "CREATE TABLE IF NOT EXISTS stories (
            storyId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            createdBy CHAR(36) NOT NULL,
            storyTitle VARCHAR(225) NOT NULL,
            genre VARCHAR(50) NULL,
            status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX stories_created_by_idx (createdBy)
        ) ENGINE=InnoDB"
    );

    $database->exec(
        "CREATE TABLE IF NOT EXISTS chapters (
            chapterId INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
            storyId INT NOT NULL,
            chapterNum INT NOT NULL,
            chapterTitle VARCHAR(255) NULL,
            chapterBody MEDIUMTEXT NOT NULL,
            status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
            createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX chapters_story_id_idx (storyId)
        ) ENGINE=InnoDB"
    );

    $userColumns = $database->query('SHOW COLUMNS FROM users')->fetchAll(PDO::FETCH_COLUMN);
    foreach (['firstName', 'lastName'] as $column) {
        if (!in_array($column, $userColumns, true)) {
            $database->exec("ALTER TABLE users ADD COLUMN {$column} VARCHAR(255) NULL");
        }
    }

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
        $database->prepare('DELETE FROM passwordResets WHERE uuid = :uuid')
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
        ':chapterBody' => '<p>The morning they stripped Mira Vael of her crown, it rained.</p>',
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