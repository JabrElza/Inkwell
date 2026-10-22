<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

function createTestUser(PDO $database,
    string $username,
    string $password,
    string $email,
    string $firstName,
    string $lastName
    ): ?string {
    
    // checks if username or email exists
    $existing = $database->prepare('SELECT 1 FROM users WHERE email = :email OR username = :username LIMIT 1');
    $existing->execute([':email' => $email, ':username' => $username]);
    if ($existing->fetchColumn() !== false) { return null; }

    // generates uuid and password hash
    $uuidBytes = random_bytes(16);
    $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
    $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
    $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));
    $passwordHash = password_hash($password, PASSWORD_DEFAULT);
    if ($passwordHash === false) { throw new RuntimeException('Unable to hash test user password'); }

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

    // returns uuid if you need to do anything further with the user
    return $uuid;
}

function createStory(PDO $database): ?string {

    }

$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'creating users';
    $kathyUuid = createTestUser($database,
        "Kathy",
        'mechalily',
        'katherine@oortcloud.com',
        'Kathy',
        'Burger'
    );
    $nicholeUuid = createTestUser($database,
        "Nichole",
        'password',
        'princess@gmail.com',
        'Nichole',
        'Anonymous'
    );

    // Her story is only seeded alongside a newly created account.
    if ($nicholeUuid !== null) {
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
    }

    $stage = 'committing the transaction';
    $database->commit();
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    sendTextResponse(['success : false', 'error : ' . $stage]);
}
