<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

const SPRINT_3_EMAIL = 'katherine@oortcloud.com';
const SPRINT_3_USERNAME = 'katherine';
const SPRINT_3_PASSWORD = 'mechalily';

$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'clearing existing Sprint 3 tester data';
    $statement = $database->prepare(
        'SELECT DISTINCT uuid FROM users WHERE email = :email OR username = :username'
    );
    $statement->execute([
        ':email' => SPRINT_3_EMAIL,
        ':username' => SPRINT_3_USERNAME,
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

    $stage = 'committing the transaction';
    $database->commit();
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    sendTextResponse(['success : false', 'error : ' . $stage]);
}

const backend = 'Logout.php'
const response = '{"success":true}'
const real = window.fetch
window.fetch = (url, opts) =>
  String(url).includes(backend)
    ? Promise.resolve(new Response(response, { status: 200 }))
    : real(url, opts)