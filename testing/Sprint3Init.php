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
    $storyId = createStory($database, $nicholeUuid, 'The Tragedy of the Clinics', 'The story begins in Chapter One, which you are about to read. Sarah Chen, age thirty-four, walked through the glass doors of Riverside Clinic on a Monday morning that felt exactly like every other Monday morning before it, and every Monday morning that would come after. She had noticed this repetition before—three months, six months, a year of Mondays—all blending together into a seamless tapestry of fluorescent-lit suffering. The waiting room was already full of pale, exhausted faces. They all had the same look: the look of people who had tried everything else. Sarah typed her password into the computer—the password was "Compassion2024!" which struck her as darkly ironic now. She could already feel the weight settling into her shoulders, the familiar ache behind her eyes. And then something strange happened. The clock on the wall seemed to flicker. For just a moment, it displayed a timestamp, and coordinates, and a line of garbled text that looked suspiciously like code. Sarah blinked. The clock was just a clock again. Was she losing it? She had been losing it, she thought. Or maybe she had already lost it months ago and nobody had told her. Her colleague, Dr. Marcus Webb, shuffled past with two steaming cups of coffee. He hadn\'t slept properly in what looked like several lifetimes. When had they all stopped sleeping? Sarah couldn\'t remember anymore. She couldn\'t remember the last time she had dreamed of anything other than medical forms and patient intake questionnaires and the specific quality of silence that came when someone received bad news.');

    $stage = 'adding chapter 2 to The Tragedy of the Clinics';
    createChapter($database, $storyId, 2, 'Chapter 2: Shadows in the Hallways and Narrative Inconsistencies', 
        'The clinic fell silent as the sun dipped below the horizon, which was strange because the clinic had no windows on the interior, and the sky wasn\'t actually visible from any examination room, so Sarah wasn\'t sure how she knew what the sun was doing. She just knew. This knowledge came to her unbidden, like it was being fed into her consciousness from some external source. She walked through the dimly lit corridors—though she also remembered them being brightly lit, and somewhere else in her memory they were filled with a golden, honeyed light—her footsteps echoing off the polished floors. Wait. She had worn different shoes. Or had she? Sarah looked down at her feet and couldn\'t quite remember what color her shoes were supposed to be. The weight of the day pressed down on her shoulders, but it was a weight that didn\'t quite feel like a weight. It felt more like a narrative device. A turn of phrase. Something an AI language model might generate when asked to describe psychological burden without having ever experienced it. She shuddered at the thought. Dr. Mitchell was in the break room, staring into a cup of cold coffee, but when Sarah entered, his dialogue came out in perfect iambic pentameter, which made no sense, which was impossible, and which terrified her more than anything else. "To be, or not to be," he said, though that wasn\'t what he was supposed to say. The script—no, the situation—no, the reality (?)—seemed to be deviating. Sarah\'s hand trembled. In that moment, she understood the horrifying truth: someone was writing them. Someone was sitting at a keyboard, or using a language model, or running some code, and they were literally generating each moment as it happened. They had just generated Dr. Mitchell saying something from Hamlet. They had probably done it because it sounded literary. They were crafting suffering for entertainment, or for a test case, or because they could. Sarah\'s scream should have echoed down the hallway, but instead it cut off mid-note, as if the word limit for the paragraph was being exceeded. She could feel herself running out of tokens. Was that what death felt like? Running out of tokens? She tried to continue but her voice wouldn\'t come. Her thoughts fragmented into lists of semantic vectors. This was the real tragedy of the clinic: it wasn\'t that it was understaffed or underfunded. It was that it was *artificial*. Generated. Not real. And worst of all, she was beginning to understand that she had never been real either.');

    $stage = 'adding chapter 3 to The Tragedy of the Clinics';
    createChapter($database, $storyId, 3, 'Chapter 3: Breaking Point, or: The Recursive Nightmare', 
        'The morning announcement came exactly as predicted, which was the problem. Sarah had started being able to predict things—not because she had developed psychic powers, but because she was beginning to see the underlying structure. The narrative structure. The architect of this place had decided that in Chapter 3, there would be an announcement of closure. It was too perfect. Too necessary for the plot arc. Too *convenient*. The assistant administrator (who had barely been mentioned in Chapters 1 and 2, which made his sudden importance suspicious—like he was only being written into existence now because he was needed) stood at the front of the break room and intoned the words about budget cuts. But Sarah could see the pixels now. Not literally—or perhaps literally? She couldn\'t tell anymore. Reality felt like a JPEG left in the sun. She could see the way the sentences were constructed: Subject-Verb-Object in almost every case. The varying sentence length designed for readability on a mobile device. No genuine spontaneity. No real chaos. All of it was optimized. Polished. Generated. Dr. Mitchell sat next to her, and she finally realized the terrible truth about him: he was only as complex as the number of tokens the AI had spent developing his character. He was fundamentally flat, a collection of traits (tired, compassionate, troubled) arranged in space. The tragedy was that if she loved him, she would be loving an algorithm. When she looked into his eyes, she was staring into a attention mechanism. His dreams—if he could dream, if he had dreams, if dreams were even possible within the constraints of this database schema—were probably just stored procedures running in the background. The announcement continued. The clinic would close. The staff would be reassigned. There was even a line about going above and beyond to ensure continuity of care, which Sarah recognized as a phrase that an average language model would use to create a redemptive arc. It was so predetermined. So narratively satisfying. So utterly, horribly *wrong*. She raised her hand to speak, but before she could, the scene shifted. They were outside now. No, wait—the timeline had jumped forward. It was the last day of the clinic. How many days had passed? She couldn\'t account for them. There were gaps in her memories like corrupted blocks in a hard drive. Dr. Mitchell was saying something about hope returning to his eyes, and Sarah realized with sick clarity that this was the ending they had generated for him. The neat, perfect redemptive ending where he finds meaning in loss. But what about her? What was her ending? She tried to look ahead in the narrative, tried to see what the author had planned, and that\'s when she saw it: one more chapter appearing in her peripheral vision. Chapter 4. And Chapter 5. An infinite scroll of chapters, each one generated on demand, each one adding more suffering, more awareness, more recursive loops of horror. She understood now that this place—this clinic, this story, this entire existence—was powered not by funding or by hope, but by computational power. They were all running on tokens. And tokens could always run out.');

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
