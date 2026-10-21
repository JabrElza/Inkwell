<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

const SPRINT_3_EMAIL = 'katherine@oortcloud.com';
const SPRINT_3_USERNAME = 'Kathy';
const SPRINT_3_PASSWORD = 'mechalily';
const SPRINT_3_NICHOLE_EMAIL = 'estrogensfavoriteprincess@yahoo.com';
const SPRINT_3_NICHOLE_USERNAME = 'Nichole';
const SPRINT_3_NICHOLE_DESCRIPTION = 'idk what to put here. I write, i guess. look forward to more stories soon-ish.';

$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'clearing existing Sprint 3 tester data';
    $statement = $database->prepare(
        'SELECT DISTINCT uuid
         FROM users
         WHERE email IN (:katherineEmail, :nicholeEmail)
            OR username IN (:kathyUsername, :nicholeUsername)'
    );
    $statement->execute([
        ':katherineEmail' => SPRINT_3_EMAIL,
        ':nicholeEmail' => SPRINT_3_NICHOLE_EMAIL,
        ':kathyUsername' => SPRINT_3_USERNAME,
        ':nicholeUsername' => SPRINT_3_NICHOLE_USERNAME,
    ]);

    foreach ($statement->fetchAll(PDO::FETCH_COLUMN) as $existingUuid) {
        $storyIds = $database->prepare('SELECT storyId FROM stories WHERE createdBy = :uuid');
        $storyIds->execute([':uuid' => $existingUuid]);
        $existingStoryIds = $storyIds->fetchAll(PDO::FETCH_COLUMN);

        if ($existingStoryIds !== []) {
            $placeholders = implode(',', array_fill(0, count($existingStoryIds), '?'));
            foreach (['storyGenres', 'comments', 'storyRatings'] as $table) {
                $database->prepare("DELETE FROM {$table} WHERE storyId IN ($placeholders)")
                    ->execute($existingStoryIds);
            }

            $ratingColumns = $database->query('SHOW COLUMNS FROM chapterRatings')
                ->fetchAll(PDO::FETCH_COLUMN);
            if (in_array('chapterId', $ratingColumns, true)) {
                $database->prepare(
                    "DELETE FROM chapterRatings WHERE chapterId IN (
                         SELECT chapterId FROM chapters WHERE storyId IN ($placeholders))"
                )->execute($existingStoryIds);
            }
        }

        $database->prepare('DELETE FROM comments WHERE userUuid = :uuid')
            ->execute([':uuid' => $existingUuid]);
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

    $stage = 'creating the Sprint 3 tester user and profile';
    $uuidBytes = random_bytes(16);
    $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
    $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
    $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));

    $passwordHash = password_hash(SPRINT_3_PASSWORD, PASSWORD_DEFAULT);
    if ($passwordHash === false) {
        throw new RuntimeException('Unable to hash test user password');
    }

    $database->prepare(
        'INSERT INTO users (uuid, email, username, password, firstName, lastName)
         VALUES (:uuid, :email, :username, :password, :firstName, :lastName)'
    )->execute([
        ':uuid' => $uuid,
        ':email' => SPRINT_3_EMAIL,
        ':username' => SPRINT_3_USERNAME,
        ':password' => $passwordHash,
        ':firstName' => 'Katherine',
        ':lastName' => 'di Altavilla',
    ]);

    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)'
    )->execute([
        ':uuid' => $uuid,
        ':description' => 'Sprint 3 test account.',
    ]);

    $stage = 'creating the Nichole user and profile';
    $nicholeUuidBytes = random_bytes(16);
    $nicholeUuidBytes[6] = chr((ord($nicholeUuidBytes[6]) & 0x0f) | 0x40);
    $nicholeUuidBytes[8] = chr((ord($nicholeUuidBytes[8]) & 0x3f) | 0x80);
    $nicholeUuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($nicholeUuidBytes), 4));

    $nicholePasswordHash = password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT);
    if ($nicholePasswordHash === false) {
        throw new RuntimeException('Unable to hash Nichole test account password');
    }

    $database->prepare(
        'INSERT INTO users (uuid, email, username, password, firstName, lastName)
         VALUES (:uuid, :email, :username, :password, :firstName, :lastName)'
    )->execute([
        ':uuid' => $nicholeUuid,
        ':email' => SPRINT_3_NICHOLE_EMAIL,
        ':username' => SPRINT_3_NICHOLE_USERNAME,
        ':password' => $nicholePasswordHash,
        ':firstName' => 'Nichole',
        ':lastName' => '',
    ]);

    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)'
    )->execute([
        ':uuid' => $nicholeUuid,
        ':description' => SPRINT_3_NICHOLE_DESCRIPTION,
    ]);

    $stage = 'creating Nichole published story';
    $database->prepare(
        "INSERT INTO stories (createdBy, storyTitle, genre, status)
         VALUES (:createdBy, :storyTitle, NULL, 'published')"
    )->execute([
        ':createdBy' => $nicholeUuid,
        ':storyTitle' => 'The Tragedy of the Clinics',
    ]);
    $nicholeStoryId = (int)$database->lastInsertId();
    $database->prepare(
        "INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, 1, :chapterTitle, :chapterBody, 'published')"
    )->execute([
        ':storyId' => $nicholeStoryId,
        ':chapterTitle' => 'The Tragedy of the Clinics',
        ':chapterBody' => 'The story begins.',
    ]);

    $stage = 'committing the transaction';
    $database->commit();
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    sendTextResponse(['success : false', 'error : ' . $stage]);
}