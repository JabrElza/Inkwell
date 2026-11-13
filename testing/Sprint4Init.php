<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

#???

try {
    $database = getDatabaseConnection();
    $database->exec(
        'CREATE TABLE IF NOT EXISTS StoryProgress (
            uuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            chapterId INT NULL,
            scrollPercentage TINYINT UNSIGNED NULL,
            PRIMARY KEY (uuid, storyId),
            INDEX story_progress_story_idx (storyId)
        ) ENGINE=InnoDB'
    );
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    error_log('Sprint 4 initialization error: ' . $exception->getMessage());
    sendTextResponse(['success : false']);
}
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
        ':description' => 'Sprint 4 test account.',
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

function createChapter(PDO $database,
    int $storyId,
    int $chapterNum,
    string $chapterTitle,
    string $chapterBody,
    string $status = 'published'
): int {
    
    // Check if chapter already exists
    $existing = $database->prepare('SELECT chapterId FROM chapters WHERE storyId = :storyId AND chapterNum = :chapterNum LIMIT 1');
    $existing->execute([':storyId' => $storyId, ':chapterNum' => $chapterNum]);
    $existingId = $existing->fetchColumn();
    
    if ($existingId !== false) {
        // Update existing chapter
        $database->prepare(
            'UPDATE chapters SET chapterTitle = :chapterTitle, chapterBody = :chapterBody, status = :status
             WHERE chapterId = :chapterId'
        )->execute([
            ':chapterTitle' => $chapterTitle,
            ':chapterBody' => $chapterBody,
            ':status' => $status,
            ':chapterId' => $existingId,
        ]);
        return (int)$existingId;
    }
    
    // Insert new chapter if it doesn't exist
    $database->prepare(
        'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
    )->execute([
        ':storyId' => $storyId,
        ':chapterNum' => $chapterNum,
        ':chapterTitle' => $chapterTitle,
        ':chapterBody' => $chapterBody,
        ':status' => $status,
    ]);
    
    return (int)$database->lastInsertId();
}

// SCRIPT
$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'creating follows table if it does not exist';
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

    $stage = 'creating test users for Following Feed tests';
    // User who follows another author
    $followingTestUuid = createTestUser($database,
        "followingtest",
        'followingpass',
        'followingtest@gmail.com',
        'Following',
        'Tester'
    );
    
    // User who has no followers
    $noFollowersTestUuid = createTestUser($database,
        "nofollowerstest",
        'followingpass',
        'nofollowerstest@gmail.com',
        'NoFollowers',
        'Tester'
    );
    
    // Author who is followed
    $followedAuthorUuid = createTestUser($database,
        "FollowedAuthor",
        'authorpass',
        'followedauthor@gmail.com',
        'Followed',
        'Author'
    );
    
    // Author who is not followed
    $unfollowedAuthorUuid = createTestUser($database,
        "UnfollowedAuthor",
        'authorpass',
        'unfollowedauthor@gmail.com',
        'Unfollowed',
        'Author'
    );

    $stage = 'creating profiles';
    createProfile($database, $followingTestUuid,
        'I love following authors and reading their stories.'
    );
    createProfile($database, $noFollowersTestUuid,
        'I have not followed anyone yet.'
    );
    createProfile($database, $followedAuthorUuid,
        'I am an author that people follow.'
    );
    createProfile($database, $unfollowedAuthorUuid,
        'I am an author that nobody follows.'
    );

    $stage = 'initializing follow relationships';
    $createFollowEntry = $database->prepare(
        "INSERT INTO follows (uuid, followerOf, followedBy)
         VALUES (:uuid, '[]', '[]')
         ON DUPLICATE KEY UPDATE uuid = uuid"
    );
    $createFollowEntry->execute([':uuid' => $followingTestUuid]);
    $createFollowEntry->execute([':uuid' => $noFollowersTestUuid]);
    $createFollowEntry->execute([':uuid' => $followedAuthorUuid]);
    $createFollowEntry->execute([':uuid' => $unfollowedAuthorUuid]);

    $setFollowLists = $database->prepare(
        'UPDATE follows
         SET followerOf = :followerOf, followedBy = :followedBy,
             updatedAt = CURRENT_TIMESTAMP
         WHERE uuid = :uuid'
    );
    
    // followingtest follows FollowedAuthor
    $setFollowLists->execute([
        ':uuid' => $followingTestUuid,
        ':followerOf' => json_encode([$followedAuthorUuid], JSON_THROW_ON_ERROR),
        ':followedBy' => '[]',
    ]);
    
    // FollowedAuthor is followed by followingtest
    $setFollowLists->execute([
        ':uuid' => $followedAuthorUuid,
        ':followerOf' => '[]',
        ':followedBy' => json_encode([$followingTestUuid], JSON_THROW_ON_ERROR),
    ]);
    
    // nofollowerstest follows nobody
    $setFollowLists->execute([
        ':uuid' => $noFollowersTestUuid,
        ':followerOf' => '[]',
        ':followedBy' => '[]',
    ]);
    
    // UnfollowedAuthor has nobody following them
    $setFollowLists->execute([
        ':uuid' => $unfollowedAuthorUuid,
        ':followerOf' => '[]',
        ':followedBy' => '[]',
    ]);

    $stage = 'creating stories from followed author';
    $storyId = createStory($database, $followedAuthorUuid, 'Following Test Story', 'This is a test story from an author that is being followed. It should appear in the Following tab for followingtest@gmail.com');

    $stage = 'creating stories from unfollowed author';
    createStory($database, $unfollowedAuthorUuid, 'Unfollowed Story', 'This is a test story from an author that is NOT being followed. It should NOT appear in the Following tab.');

    $stage = 'committing the transaction';
    $database->commit();

    $stage = 'returning response';
    sendJsonResponse([
        'success' => true,
        'message' => 'Sprint 4 initialization complete',
        'testAccounts' => [
            'followingTest' => [
                'email' => 'followingtest@gmail.com',
                'password' => 'followingpass',
                'follows' => 'FollowedAuthor',
            ],
            'noFollowersTest' => [
                'email' => 'nofollowerstest@gmail.com',
                'password' => 'followingpass',
                'follows' => 'nobody',
            ],
            'followedAuthor' => [
                'email' => 'followedauthor@gmail.com',
                'password' => 'authorpass',
                'username' => 'FollowedAuthor',
            ],
            'unfollowedAuthor' => [
                'email' => 'unfollowedauthor@gmail.com',
                'password' => 'authorpass',
                'username' => 'UnfollowedAuthor',
            ],
        ],
    ]);
} catch (Throwable $exception) {
    if ($database->inTransaction()) {
        $database->rollBack();
    }
    error_log("Sprint 4 initialization failed at stage \"$stage\": " . $exception->getMessage());
    sendJsonResponse([
        'success' => false,
        'error' => "Initialization failed at stage \"$stage\"",
        'details' => $exception->getMessage(),
    ]);
}
