<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

function sendFollowingStoriesError(int $status, string $message): never
{
    http_response_code($status);
    echo json_encode(['success' => false, 'error' => $message], JSON_THROW_ON_ERROR);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    sendFollowingStoriesError(405, 'Method not allowed');
}

if ($_GET !== []) {
    sendFollowingStoriesError(400, 'Undefined request');
}

try {
    $sessionToken = getSessionToken();
    if ($sessionToken === null || !preg_match('/^[a-f0-9]{64}$/', $sessionToken)) {
        sendFollowingStoriesError(401, 'Not authenticated');
    }

    $database = getDatabaseConnection();
    $user = findSessionUser($database, $sessionToken);

    if ($user === null) {
        sendFollowingStoriesError(401, 'Not authenticated');
    }

    $followStatement = $database->prepare(
        'SELECT followerOf FROM follows WHERE uuid = :uuid LIMIT 1'
    );
    $followStatement->execute([':uuid' => $user['uuid']]);
    $encodedFollowList = $followStatement->fetchColumn();

    if ($encodedFollowList === false) {
        echo json_encode(['success' => true, 'followed_stories' => []], JSON_THROW_ON_ERROR);
        exit;
    }

    $followedUuids = json_decode(
        (string)$encodedFollowList,
        true,
        512,
        JSON_THROW_ON_ERROR
    );
    if (!is_array($followedUuids) || !array_is_list($followedUuids)) {
        throw new RuntimeException('Invalid follow list');
    }

    foreach ($followedUuids as $followedUuid) {
        if (!is_string($followedUuid)) {
            throw new RuntimeException('Invalid follow list');
        }
    }

    $followedUuids = array_values(array_unique($followedUuids));
    if ($followedUuids === []) {
        echo json_encode(['success' => true, 'followed_stories' => []], JSON_THROW_ON_ERROR);
        exit;
    }

    $placeholders = implode(', ', array_fill(0, count($followedUuids), '?'));
    $storyStatement = $database->prepare(
        "SELECT storyId
         FROM stories
         WHERE status = 'published'
           AND createdBy IN ($placeholders)
         ORDER BY storyId"
    );
    $storyStatement->execute($followedUuids);

    echo json_encode([
        'success' => true,
        'followed_stories' => array_map(
            'intval',
            $storyStatement->fetchAll(PDO::FETCH_COLUMN)
        ),
    ], JSON_THROW_ON_ERROR);
} catch (Throwable $exception) {
    error_log('Get following stories error: ' . $exception->getMessage());
    sendFollowingStoriesError(500, 'Unable to load followed stories');
}
