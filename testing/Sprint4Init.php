<?php
// INIT
declare(strict_types=1);
require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';
require_once __DIR__ . '/../backend/LibraryStorage.php';
require_once __DIR__ . '/../backend/Genre.php';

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
        $existingUuid = (string)$existingUuid;
        $database->prepare(
            'UPDATE users
             SET email = :email, username = :username, password = :password,
                 firstName = :firstName, lastName = :lastName, language = \'en-US\'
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
        'INSERT INTO users (uuid, email, username, password, firstName, lastName, language)
         VALUES (:uuid, :email, :username, :password, :firstName, :lastName, \'en-US\')'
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

    // if a story with that title and author already exists, resets it (and its first chapter) to the given details
    $existing = $database->prepare('SELECT storyId FROM stories WHERE storyTitle = :storyTitle AND createdBy = :createdBy ORDER BY storyId LIMIT 1');
    $existing->execute([':storyTitle' => $title, ':createdBy' => $uuid]);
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

$database = null;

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

    $stage = 'creating StoryProgress table if it does not exist';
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
    $stage = 'creating library tables if they do not exist';
    $database->exec(
        'CREATE TABLE IF NOT EXISTS libraryCompletions (
            userUuid CHAR(36) NOT NULL,
            storyId INT NOT NULL,
            completedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (userUuid, storyId),
            INDEX library_completions_story_idx (storyId)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );
    $database->exec(
        'CREATE TABLE IF NOT EXISTS libraryAchievements (
            userUuid CHAR(36) NOT NULL,
            achievementCode VARCHAR(64) NOT NULL,
            awardedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (userUuid, achievementCode)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );
    $database->exec(
        "CREATE TABLE IF NOT EXISTS libraryVisibility (
            userUuid CHAR(36) NOT NULL PRIMARY KEY,
            visibility ENUM('public', 'private') NOT NULL DEFAULT 'public'
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4"
    );

    $stage = 'adding the users language column if it does not exist';
    $languageColumn = $database->query("SHOW COLUMNS FROM users LIKE 'language'")->fetch();
    if ($languageColumn === false) {
        $database->exec(
            "ALTER TABLE users
             ADD COLUMN language VARCHAR(35) NOT NULL DEFAULT 'en-US'"
        );
    }

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'creating test users';
    $users = [
        'followingtest' => ['followingpass', 'followingtest@gmail.com', 'Following', 'Tester'],
        'nofollowerstest' => ['followingpass', 'nofollowerstest@gmail.com', 'NoFollowers', 'Tester'],
        'FollowedAuthor' => ['authorpass', 'followedauthor@gmail.com', 'Followed', 'Author'],
        'UnfollowedAuthor' => ['authorpass', 'unfollowedauthor@gmail.com', 'Unfollowed', 'Author'],
        'A' => ['papasoso', 'a@a.a', 'Aisha', 'Ahmed Abdali'],
        'B' => ['papasoso', 'b@b.b', 'Bahar', 'Bayram Bahmanov'],
        'C' => ['papasoso', 'c@c.c', 'Chandra', 'Chitra Chakraborty'],
        'D' => ['papasoso', 'd@d.d', 'Dara', 'Durga Devi'],
        'librarytest' => ['librarypass', 'librarytest@gmail.com', 'Library', 'Tester'],
        'profileviewtest' => ['profilepass', 'profileviewtest@gmail.com', 'Profile', 'Viewer'],
        'DrMagnus' => ['RisenFromSlumber', 'MagnusHirschfeld@necromancy.edu', 'Magnus', 'Hirschfeld'],
        'uncreativeusername' => ['YOUSHALLPASS', 'hburgher@cook.in', 'Hamm', 'Burgher'],
        'Sprint3Burger' => ['Sprint3Pass', 'Sprint3Burger@piz.za', 'Sprint3', 'Burger'],
    ];
    $uuids = [];
    foreach ($users as $username => $data) {
        $uuids[$username] = createTestUser($database, $username, $data[0], $data[1], $data[2], $data[3]);
    }

    $database->prepare(
        'UPDATE users SET language = \'en-US\' WHERE uuid = :uuid'
    )->execute([':uuid' => $uuids['uncreativeusername']]);

    [$followingTestUuid, $noFollowersTestUuid, $followedAuthorUuid, $unfollowedAuthorUuid, $userAUuid, $userBUuid, $userCUuid, $userDUuid, $libraryTestUuid, $profileViewerUuid]
        = array_values($uuids);

    $stage = 'creating profiles';
    $profiles = [
        'followingtest' => 'I love following authors and reading their stories.',
        'nofollowerstest' => 'I have not followed anyone yet.',
        'FollowedAuthor' => 'I am an author that people follow.',
        'UnfollowedAuthor' => 'I am an author that nobody follows.',
        'A' => 'User A - follows B, C, D.',
        'B' => 'User B - published stories B1 and B2.',
        'C' => 'User C - has no published stories.',
        'D' => 'User D - published story D1 and unpublished story D2.',
        'librarytest' => 'Library feature test account.',
        'profileviewtest' => 'Profile viewing test account.',
        'DrMagnus' => 'Language feature test account.',
        'uncreativeusername' => 'Language feature test account.',
        'Sprint3Burger' => 'Sprint 3 regression test account.',
    ];
    foreach ($users as $username => $_) {
        createProfile($database, $uuids[$username], $profiles[$username]);
    }

    $stage = 'setting up follow relationships';
    $initFollows = $database->prepare("INSERT INTO follows (uuid, followerOf, followedBy) VALUES (:uuid, '[]', '[]') ON DUPLICATE KEY UPDATE uuid = uuid");
    foreach ($uuids as $uuid) { $initFollows->execute([':uuid' => $uuid]); }

    $setFollows = $database->prepare('UPDATE follows SET followerOf = :f, followedBy = :b, updatedAt = CURRENT_TIMESTAMP WHERE uuid = :uuid');
    $follows = [
        $followingTestUuid => [[$followedAuthorUuid], []],
        $followedAuthorUuid => [[], [$followingTestUuid]],
        $noFollowersTestUuid => [[], []],
        $unfollowedAuthorUuid => [[], []],
        $userAUuid => [[$userBUuid, $userCUuid, $userDUuid], []],
        $userBUuid => [[], [$userAUuid]],
        $userCUuid => [[], [$userAUuid]],
        $userDUuid => [[], [$userAUuid]],
    ];
    foreach ($follows as $uuid => [$following, $followers]) {
        $setFollows->execute([':uuid' => $uuid, ':f' => json_encode($following, JSON_THROW_ON_ERROR), ':b' => json_encode($followers, JSON_THROW_ON_ERROR)]);
    }

    $stage = 'creating stories';
    createStory($database, $followedAuthorUuid, 'Following Test Story', 'This is a test story from an author that is being followed. It should appear in the Following tab for followingtest@gmail.com');
    createStory($database, $unfollowedAuthorUuid, 'Unfollowed Story', 'This is a test story from an author that is NOT being followed. It should NOT appear in the Following tab.');
    $b1Id = createStory($database, $userBUuid, 'B1', 'This is story B1 published by User B. It is the first of two stories.');
    $b2Id = createStory($database, $userBUuid, 'B2', 'This is story B2 published by User B. It is the second story.');
    $d1Id = createStory($database, $userDUuid, 'D1', 'This is story D1 published by User D. User D has only this published story.');
    createStory(
        $database,
        $userDUuid,
        'D2',
        'This is unpublished story D2 by User D.',
        null,
        'draft'
    );
    $libraryStoryId = createStory(
        $database,
        $libraryTestUuid,
        'Library Test Story',
        'This story is used to verify reading history, achievements, and library privacy.'
    );

    $stage = 'adding chapters to stories';
    createChapter($database, $b1Id, 2, 'Chapter 2: The Beginning', 'User B continues the narrative in chapter two of story B1.');
    createChapter($database, $b1Id, 3, 'Chapter 3: Rising Action', 'The plot thickens as tensions rise in this third chapter.');
    createChapter($database, $b2Id, 2, 'Chapter 2: Developments', 'Story B2 develops with new twists in this chapter.');
    createChapter($database, $d1Id, 2, 'Chapter 2: Climax', 'The story reaches its climax in this second chapter.');

    $stage = 'creating revolutionary story fixtures';
    $revolutionaryStories = require __DIR__ . '/Sprint4Stories.php';
    foreach ($revolutionaryStories as $story) {
        $chapters = [];
        foreach ($story['chapters'] as [$chapterTitle, $chapterBody]) {
            $paragraphs = explode("\n\n", str_replace("\r\n", "\n", trim($chapterBody)));
            $html = implode('', array_map(
                static fn(string $paragraph): string => '<p>' . htmlspecialchars($paragraph, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') . '</p>',
                $paragraphs
            ));
            $chapters[] = [$chapterTitle, $html];
        }
        $storyId = createStory(
            $database,
            $uuids[$story['author']],
            $story['title'],
            $chapters[0][1],
            $story['genre']
        );
        replaceStoryGenres($database, $storyId, [$story['genre']]);
        foreach ($chapters as $index => [$chapterTitle, $chapterBody]) {
            createChapter($database, $storyId, $index + 1, $chapterTitle, $chapterBody);
        }
    }

    $stage = 'committing the transaction';
    $database->commit();

    $stage = 'resetting library visibility and completion fixtures';
    $database->prepare(
        'DELETE FROM libraryCompletions WHERE userUuid = :userUuid'
    )->execute([':userUuid' => $libraryTestUuid]);
    $database->prepare(
        'DELETE FROM libraryAchievements WHERE userUuid = :userUuid'
    )->execute([':userUuid' => $libraryTestUuid]);
    recordLibraryCompletion($database, $libraryTestUuid, $libraryStoryId);
    updateLibraryVisibility($database, $libraryTestUuid, 'public');

    $stage = 'returning response';
    sendJsonResponse([
        'success' => true,
        'message' => 'Sprint 4 initialization complete. Check Sprint4Init.php internals for login details.',
        'testAccounts' => [
            'followingtest' => ['email' => 'followingtest@gmail.com', 'password' => 'followingpass', 'follows' => 'FollowedAuthor'],
            'nofollowerstest' => ['email' => 'nofollowerstest@gmail.com', 'password' => 'followingpass', 'follows' => 'nobody'],
            'FollowedAuthor' => ['email' => 'followedauthor@gmail.com', 'password' => 'authorpass', 'username' => 'FollowedAuthor'],
            'UnfollowedAuthor' => ['email' => 'unfollowedauthor@gmail.com', 'password' => 'authorpass', 'username' => 'UnfollowedAuthor'],
            'A' => ['email' => 'a@a.a', 'password' => 'papasoso', 'username' => 'A', 'follows' => 'B, C, D'],
            'B' => ['email' => 'b@b.b', 'password' => 'papasoso', 'username' => 'B', 'stories' => 'B1, B2'],
            'C' => ['email' => 'c@c.c', 'password' => 'papasoso', 'username' => 'C', 'stories' => 'none'],
            'D' => ['email' => 'd@d.d', 'password' => 'papasoso', 'username' => 'D', 'stories' => 'D1 published, D2 unpublished'],
            'librarytest' => ['email' => 'librarytest@gmail.com', 'password' => 'librarypass', 'username' => 'librarytest'],
            'profileviewtest' => ['email' => 'profileviewtest@gmail.com', 'password' => 'profilepass', 'username' => 'profileviewtest'],
            'DrMagnus' => ['email' => 'MagnusHirschfeld@necromancy.edu', 'password' => 'RisenFromSlumber', 'username' => 'DrMagnus'],
            'uncreativeusername' => ['email' => 'hburgher@cook.in', 'password' => 'YOUSHALLPASS', 'username' => 'uncreativeusername'],
            'Sprint3Burger' => ['email' => 'Sprint3Burger@piz.za', 'password' => 'Sprint3Pass', 'username' => 'Sprint3Burger'],
        ],
    ]);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }
    error_log("Sprint 4 initialization failed at stage \"$stage\": " . $exception->getMessage());
    sendJsonResponse([
        'success' => false,
        'error' => "Initialization failed at stage \"$stage\"",
        'details' => $exception->getMessage(),
    ]);
}
