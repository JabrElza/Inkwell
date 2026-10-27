<?php
declare(strict_types=1);
require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
header('Content-Type: application/json; charset=utf-8');
function respond(int $status, array $body): void {
    http_response_code($status); echo json_encode($body); exit;
}
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET'); respond(405, ['success'=>false, 'error'=>'Method not allowed']);
}
try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if (!$user) respond(401, ['success'=>false, 'error'=>'Authentication required']);
    $query = $_GET['query'] ?? '';
    if (!is_string($query) || mb_strlen($query) > 100)
        respond(400, ['success'=>false, 'error'=>'Search text must be 100 characters or fewer']);
    $query = trim($query);
    if ($query === '') respond(200, ['success'=>true, 'users'=>[]]);
    // LOCATE treats user-entered percent and underscore literally.
    $statement = $database->prepare(
        'SELECT uuid AS userUuid, username FROM SignUp
         WHERE LOCATE(:query, username) > 0 AND uuid <> :me
         ORDER BY username, uuid LIMIT 8'
    );
    $statement->execute([':query'=>$query, ':me'=>$user['uuid']]);
    respond(200, ['success'=>true, 'users'=>$statement->fetchAll(PDO::FETCH_ASSOC)]);
} catch (Throwable $exception) {
    error_log('Collaboration search: ' . $exception->getMessage());
    respond(500, ['success'=>false, 'error'=>'Unable to search users']);
}

