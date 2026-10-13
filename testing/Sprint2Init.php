<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

const SPRINT_2_EMAIL = 'Sprint2Tester@gmail.com';
const SPRINT_2_USERNAME = 'Sprint2Tester';

$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

    $stage = 'starting the transaction';
    $database->beginTransaction();

    $stage = 'clearing existing Sprint2Tester data';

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
        $storyIds = $database->prepare(
            'SELECT storyId FROM stories WHERE createdBy = :uuid'
        );
        $storyIds->execute([':uuid' => $existingUuid]);
        $existingStoryIds = $storyIds->fetchAll(PDO::FETCH_COLUMN);

        if ($existingStoryIds !== []) {
            $placeholders = implode(',', array_fill(0, count($existingStoryIds), '?'));
            foreach (['storyGenres', 'comments', 'storyRatings'] as $table) {
                $database->prepare("DELETE FROM {$table} WHERE storyId IN ($placeholders)")
                    ->execute($existingStoryIds);
            }

            // chapterRatings' columns aren't known, so only delete if it keys on chapterId.
            $ratingColumns = $database->query('SHOW COLUMNS FROM chapterRatings')
                ->fetchAll(PDO::FETCH_COLUMN);
            if (in_array('chapterId', $ratingColumns, true)) {
                $database->prepare(
                    "DELETE FROM chapterRatings WHERE chapterId IN (
                         SELECT chapterId FROM chapters WHERE storyId IN ($placeholders))"
                )->execute($existingStoryIds);
            }
        }

        // Comments the tester left on other users' stories.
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

    $stage = 'creating the Sprint2Tester user and profile';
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

    $stage = 'inserting stories, genres, and chapters';
    $stories = [
        [
            'The Hollow Crown',
            'published',
            null,
            [[
                'The Coronation',
                "The crown was cold against Elara's hands. Beyond the palace windows, the city waited for a queen. To be continued.",
            ]],
        ],
        [
            'Meridian',
            'published',
            null,
            [[
                'North Star',
                'At midnight, Mara found the old observatory still glowing above the harbor.',
            ]],
        ],
        ['New story idea', 'draft', null, []],
        [
            'Science Fiction Search Test Story',
            'published',
            'Science Fiction',
            [['Signal Beyond Europa', 'A signal echoed from Europa beneath the frozen ocean.']],
        ],
        ['Fantasy Search Test Story', 'published', 'Fantasy', []],
        [
            'Genre Change Acceptance Story',
            'published',
            'Fantasy',
            [['Genre Change Chapter', 'This published chapter remains visible after the genre is changed.']],
        ],
        [
            'Table of Contents Test Story',
            'published',
            null,
            [
                ['The Arrival', 'The ship entered orbit above Europa.'],
                ['The Signal', 'A signal repeated from beneath the ice.'],
                ['The Descent', 'The crew descended toward the hidden ocean.'],
            ],
        ],
        [
            'Single Chapter Table of Contents Story',
            'published',
            null,
            [['The Only Chapter', 'This story contains one published chapter.']],
        ],
        [
            'Chapter Navigation Test Story',
            'published',
            null,
            [
                ['First Existing Chapter', 'This is the original content of the first existing chapter.'],
                ['Second Existing Chapter', 'This is the original content of the second existing chapter.'],
            ],
        ],
        ['Empty Chapter Test Story', 'published', null, []],
        [
            'Repeated Chapter Test Story',
            'published',
            null,
            [['Original First Chapter', 'This is the original first chapter.']],
        ],
    ];
    $insertStory = $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, genre, status)
         VALUES (:createdBy, :storyTitle, :genre, :status)'
    );
    $insertGenre = $database->prepare(
        'INSERT INTO storyGenres (storyId, genre) VALUES (:storyId, :genre)'
    );
    $insertChapter = $database->prepare(
        'INSERT INTO chapters (storyId, chapterNum, chapterTitle, chapterBody, status)
         VALUES (:storyId, :chapterNum, :chapterTitle, :chapterBody, :status)'
    );

    foreach ($stories as [$storyTitle, $status, $genre, $chapters]) {
        $insertStory->execute([
            ':createdBy' => $uuid,
            ':storyTitle' => $storyTitle,
            ':genre' => $genre,
            ':status' => $status,
        ]);

        $storyId = (int)$database->lastInsertId();
        if ($genre !== null) {
            $insertGenre->execute([':storyId' => $storyId, ':genre' => $genre]);
        }

        foreach ($chapters as $chapterNum => [$chapterTitle, $chapterBody]) {
            $insertChapter->execute([
                ':storyId' => $storyId,
                ':chapterNum' => $chapterNum + 1,
                ':chapterTitle' => $chapterTitle,
                ':chapterBody' => $chapterBody,
                ':status' => 'published',
            ]);
        }
    }

    $stage = 'committing the transaction';
    $database->commit();
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    $rollbackNote = null;
    if (isset($database) && $database->inTransaction()) {
        try {
            $database->rollBack();
        } catch (Throwable $rollbackException) {
            $rollbackNote = 'rollback also failed: ' . $rollbackException->getMessage();
        }
    }

    error_log("Sprint 2 initializer error while {$stage}: " . $exception->getMessage());

    $lines = ['success : false', "failed while : {$stage}"];
    if ($exception instanceof PDOException) {
        $lines[] = 'error type : database error (SQLSTATE ' . (string)$exception->getCode() . ')';
    } elseif ($exception instanceof RuntimeException) {
        $lines[] = 'error type : configuration or runtime error';
    } else {
        $lines[] = 'error type : ' . get_class($exception);
    }
    $lines[] = 'error : ' . $exception->getMessage();
    if ($rollbackNote !== null) {
        $lines[] = $rollbackNote;
    }

    sendTextResponse($lines);
}