<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

function sendJsonResponse(array $body): never
{
    sendNoCacheHeaders();
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    sendJsonResponse(['success' => false, 'error' => 'Method not allowed']);
}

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

    $test = $_GET['test'] ?? '';

    if ($test === '1') {
        // Get Kathy's uuid
        $kathyStatement = $database->prepare('SELECT uuid FROM users WHERE email = :email LIMIT 1');
        $kathyStatement->execute([':email' => 'katherine@oortcloud.com']);
        $kathyUuid = $kathyStatement->fetchColumn();

        if ($kathyUuid === false) {
            sendJsonResponse(['success' => false, 'error' => 'Kathy not found']);
        }

        // Get "The Tragedy of the Clinics" story storyId
        $storyStatement = $database->prepare(
            'SELECT stories.storyId
             FROM stories
             INNER JOIN users ON users.uuid = stories.createdBy
             WHERE stories.storyTitle = :title AND users.username = :author
             ORDER BY stories.storyId
             LIMIT 1'
        );
        $storyStatement->execute([
            ':title' => 'The Tragedy of the Clinics',
            ':author' => 'Nichole',
        ]);
        $storyId = $storyStatement->fetchColumn();

        if ($storyId === false) {
            sendJsonResponse(['success' => false, 'error' => 'Story not found']);
        }

        // Delete progress entries for Kathy and this story
        $database->prepare('DELETE FROM StoryProgress WHERE uuid = :uuid AND storyId = :storyId')
            ->execute([':uuid' => $kathyUuid, ':storyId' => $storyId]);

        sendJsonResponse(['success' => true]);
    }

    sendJsonResponse(['success' => false, 'error' => 'Unknown test']);
} catch (Throwable $exception) {
    error_log('Testing/6.php error: ' . $exception->getMessage());
    http_response_code(500);
    sendJsonResponse(['success' => false, 'error' => 'Unable to initialize progress test']);
}
