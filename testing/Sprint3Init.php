<?php
// INIT
declare(strict_types=1);
require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

// FUNCTIONS
function sendJsonResponse(array $body): never {
    sendNoCacheHeaders();
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body);
    exit;
}

function createTestUser(PDO $database,
    string $username,
    string $password,
    string $email,
    string $firstName,
    string $lastName
    ): string {
    
    // if username or email already exists, resets that user to the given details and returns its uuid
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    if ($passwordHash === false) { throw new RuntimeException('Unable to hash test user password'); }

    $existing = $database->prepare('SELECT uuid FROM users WHERE email = :email OR username = :username LIMIT 1');
    $existing->execute([':email' => $email, ':username' => $username]);
    $existingUuid = $existing->fetchColumn();
    if ($existingUuid !== false) {
        $database->prepare(
            'UPDATE users
             SET email = :email, username = :username, password = :password,
                 firstName = :firstName, lastName = :lastName
             WHERE uuid = :uuid'
        )->execute([
            ':uuid' => $existingUuid,
            ':email' => $email,
            ':username' => $username,
            ':password' => $passwordHash,
            ':firstName' => $firstName,
            ':lastName' => $lastName,
        ]);
        return (string)$existingUuid;
    }

    // generates uuid
    $uuidBytes = random_bytes(16);
    $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
    $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
    $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));

    // inserts user into DB
    $database->prepare(
        'INSERT INTO users (uuid, email, username, password, firstName, lastName)
         VALUES (:uuid, :email, :username, :password, :firstName, :lastName)'
    )->execute([
        ':uuid' => $uuid,
        ':email' => $email,
        ':username' => $username,
        ':password' => $passwordHash,
        ':firstName' => $firstName,
        ':lastName' => $lastName,
    ]);

    // placeholder description
    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)'
    )->execute([
        ':uuid' => $uuid,
        ':description' => 'Sprint 3 test account.',
    ]);

    // returns the uuid of the new (or already existing) user
    return $uuid;
}

function createProfile(PDO $database, string $uuid, string $description): void {
    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)
         ON DUPLICATE KEY UPDATE description = :description2'
    )->execute([
        ':uuid' => $uuid,
        ':description' => $description,
        ':description2' => $description,
    ]);
}

function createStory(PDO $database,
    string $uuid,
    string $title,
    string $chapterBody,
    ?string $genre = null,
    string $status = 'published'
): int {

    // returns 0 if UUID is empty
    if ($uuid === '') { return 0; }

    // if a story with that title already exists, resets it (and its first chapter) to the given details
    $existing = $database->prepare('SELECT storyId FROM stories WHERE storyTitle = :storyTitle ORDER BY storyId LIMIT 1');
    $existing->execute([':storyTitle' => $title]);
    $existingId = $existing->fetchColumn();
    if ($existingId !== false) {
        $storyId = (int)$existingId;
        $database->prepare(
            'UPDATE stories SET createdBy = :createdBy, genre = :genre, status = :status
             WHERE storyId = :storyId'
        )->execute([
            ':createdBy' => $uuid,
            ':genre' => $genre,
            ':status' => $status,
            ':storyId' => $storyId,
        ]);

        $chapter = $database->prepare('SELECT chapterId FROM chapters WHERE storyId = :storyId AND chapterNum = 1 LIMIT 1');
        $chapter->execute([':storyId' => $storyId]);
        $chapterId = $chapter->fetchColumn();
        if ($chapterId !== false) {
            $database->prepare(
                'UPDATE chapters SET chapterTitle = :chapterTitle, chapterBody = :chapterBody, status = :status
                 WHERE chapterId = :chapterId'
            )->execute([
                ':chapterTitle' => $title,
                ':chapterBody' => $chapterBody,
                ':status' => $status,
                ':chapterId' => $chapterId,
            ]);
        } else {
            $database->prepare(
                'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
                 VALUES (:storyId, 1, :chapterTitle, :chapterBody, :status)'
            )->execute([
                ':storyId' => $storyId,
                ':chapterTitle' => $title,
                ':chapterBody' => $chapterBody,
                ':status' => $status,
            ]);
        }
        return $storyId;
    }

    // Inserts story into DB
    $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, genre, status)
         VALUES (:createdBy, :storyTitle, :genre, :status)'
    )->execute([
        ':createdBy' => $uuid,
        ':storyTitle' => $title,
        ':genre' => $genre,
        ':status' => $status,
    ]);
    $storyId = (int)$database->lastInsertId();

    // Inserts a chapter into DB
    $database->prepare(
        'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, 1, :chapterTitle, :chapterBody, :status)'
    )->execute([
        ':storyId' => $storyId,
        ':chapterTitle' => $title,
        ':chapterBody' => $chapterBody,
        ':status' => $status,
    ]);

    // returns storyId in case you need it
    return $storyId;
}

function clearStoryAnnotations(PDO $database, int $storyId): void {
    $annotationsTable = $database->query("SHOW TABLES LIKE 'annotations'");
    if ($annotationsTable->fetchColumn() === false) { return; }

    $database->prepare(
        'DELETE annotations
         FROM annotations
         INNER JOIN chapters ON chapters.chapterId = annotations.chapterId
         WHERE chapters.storyId = :storyId'
    )->execute([':storyId' => $storyId]);
}

// SCRIPT
$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'creating messages table';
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

    $column = $database->prepare(
        'SELECT COUNT(*) FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE()
           AND TABLE_NAME = :tableName
           AND COLUMN_NAME = :columnName'
    );
    $column->execute([':tableName' => 'messages', ':columnName' => 'readByRecipient']);
    if ((int)$column->fetchColumn() === 0) {
        $database->exec(
            'ALTER TABLE messages
             ADD COLUMN readByRecipient BOOLEAN NOT NULL DEFAULT FALSE'
        );
        $database->exec('UPDATE messages SET readByRecipient = TRUE');
    }

    $stage = 'creating follows table';
    $database->exec(
        'CREATE TABLE IF NOT EXISTS follows (
            uuid CHAR(36) NOT NULL PRIMARY KEY,
            followerOf JSON NOT NULL,
            followedBy JSON NOT NULL,
            updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB'
    );

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'creating users';
    $kathyUuid = createTestUser($database,
        "Kathy",
        'mechalily',
        'katherine@oortcloud.com',
        'Katherine',
        'Burger'
    );
    $nicholeUuid = createTestUser($database,
        "Nichole",
        'password',
        'mail@mail.uk',
        'Nichole',
        'Anonymous'
    );

    $stage = 'creating profiles';
    createProfile($database, $kathyUuid,
        'Hello. It is I, Katherine. Prepare to witness my glory. That is all.'
    );
    createProfile($database, $nicholeUuid,
        'idk what to put here. I write, i guess. look forward to more stories soon-ish.'
    );

    $stage = 'initializing follow relationships';
    $createFollowEntry = $database->prepare(
        "INSERT INTO follows (uuid, followerOf, followedBy)
         VALUES (:uuid, '[]', '[]')
         ON DUPLICATE KEY UPDATE uuid = uuid"
    );
    $createFollowEntry->execute([':uuid' => $kathyUuid]);
    $createFollowEntry->execute([':uuid' => $nicholeUuid]);

    $setFollowLists = $database->prepare(
        'UPDATE follows
         SET followerOf = :followerOf, followedBy = :followedBy,
             updatedAt = CURRENT_TIMESTAMP
         WHERE uuid = :uuid'
    );
    $setFollowLists->execute([
        ':uuid' => $kathyUuid,
        ':followerOf' => json_encode([$nicholeUuid], JSON_THROW_ON_ERROR),
        ':followedBy' => '[]',
    ]);
    $setFollowLists->execute([
        ':uuid' => $nicholeUuid,
        ':followerOf' => '[]',
        ':followedBy' => json_encode([$kathyUuid], JSON_THROW_ON_ERROR),
    ]);

    $stage = 'creating stories';
    $storyId = createStory($database, $nicholeUuid, 'The Tragedy of the Clinics', 'The story begins.');

    $stage = 'clearing story annotations';
    clearStoryAnnotations($database, $storyId);

    $stage = 'committing the transaction';
    $database->commit();
    sendJsonResponse(['success' => true]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) { $database->rollBack(); }
    sendJsonResponse([
        'success' => false,
        'error' => 'Failed while ' . $stage . ': ' . $exception->getMessage(),
    ]);
}
