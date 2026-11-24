<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/CityStorage.php';
require_once __DIR__ . '/Response.php';

sendNoCacheHeaders();
header('Content-Type: application/json; charset=utf-8');

function localResponse(array $body, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    localResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        localResponse(['success' => false, 'error' => 'Not signed in'], 401);
    }
    ensureCityColumn($database);
    $statement = $database->prepare('SELECT city FROM profiles WHERE uuid = :uuid');
    $statement->execute([':uuid' => $user['uuid']]);
    $city = trim((string)$statement->fetchColumn());
    if ($city === '') {
        localResponse(['success' => true, 'city' => '', 'stories' => []]);
    }
    $statement = $database->prepare(
        "SELECT s.storyId, s.storyTitle, s.description, s.coverUrl, u.username AS author
         FROM stories s
         JOIN users u ON u.uuid = s.createdBy
         JOIN profiles p ON p.uuid = u.uuid
         WHERE s.status = 'published' AND s.createdBy <> :uuid
           AND LOWER(TRIM(p.city)) = LOWER(:city)
         ORDER BY s.storyId DESC"
    );
    $statement->execute([':uuid' => $user['uuid'], ':city' => $city]);
    $stories = $statement->fetchAll();
    foreach ($stories as &$story) {
        $story['storyId'] = (int)$story['storyId'];
    }
    unset($story);
    localResponse(['success' => true, 'city' => $city, 'stories' => $stories]);
} catch (Throwable $exception) {
    error_log('GetLocalStories error: ' . $exception->getMessage());
    localResponse(['success' => false, 'error' => 'Unable to load local stories'], 500);
}
