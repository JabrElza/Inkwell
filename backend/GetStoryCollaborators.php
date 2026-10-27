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
    $storyId = filter_var($_GET['storyId'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1]]);
    if (!$storyId) respond(400, ['success'=>false, 'error'=>'Valid storyId is required']);
    $statement = $database->prepare('SELECT createdBy FROM stories WHERE storyId = :id');
    $statement->execute([':id'=>$storyId]);
    $story = $statement->fetch();
    if (!$story) respond(404, ['success'=>false, 'error'=>'Story not found']);
    if ($story['createdBy'] !== $user['uuid'])
        respond(403, ['success'=>false, 'error'=>'Only the story creator may manage collaborators']);
    $statement = $database->prepare(
        'SELECT sc.userUuid, u.username FROM storyCollaborators sc
         INNER JOIN SignUp u ON u.uuid = sc.userUuid
         WHERE sc.storyId = :id ORDER BY u.username, sc.userUuid'
    );
    $statement->execute([':id'=>$storyId]);
    respond(200, ['success'=>true, 'collaborators'=>$statement->fetchAll(PDO::FETCH_ASSOC)]);
} catch (Throwable $exception) {
    error_log('Get collaborators: ' . $exception->getMessage());
    respond(500, ['success'=>false, 'error'=>'Unable to retrieve collaborators']);
}

