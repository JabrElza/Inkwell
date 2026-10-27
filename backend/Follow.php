<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

function getUuidForUsername(PDO $database, string $username): ?string
{
    $statement = $database->prepare(
        'SELECT uuid FROM users WHERE username = :username LIMIT 1'
    );
    $statement->execute([':username' => $username]);
    $uuid = $statement->fetchColumn();

    return $uuid === false ? null : (string)$uuid;
}

function decodeFollowList(mixed $encodedList): array
{
    try {
        $list = json_decode((string)$encodedList, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $exception) {
        throw new RuntimeException('Invalid follow list stored in the database', 0, $exception);
    }

    if (!is_array($list) || !array_is_list($list)) {
        throw new RuntimeException('Invalid follow list stored in the database');
    }

    foreach ($list as $uuid) {
        if (!is_string($uuid)) {
            throw new RuntimeException('Invalid follow list stored in the database');
        }
    }

    return $list;
}

function getFollowRows(PDO $database, array $uuids, bool $forUpdate = false): array
{
    sort($uuids, SORT_STRING);
    $statement = $database->prepare(
        'SELECT uuid, followerOf, followedBy
         FROM follows
         WHERE uuid IN (?, ?)
         ORDER BY uuid' . ($forUpdate ? ' FOR UPDATE' : '')
    );
    $statement->execute($uuids);

    $rows = [];
    foreach ($statement->fetchAll() as $row) {
        if (!array_key_exists($row['uuid'], $rows)) {
            $rows[$row['uuid']] = $row;
        }
    }

    return $rows;
}

function assertFollowUsersExist(PDO $database, string $uuidA, string $uuidB): void
{
    if ($uuidA === $uuidB) {
        throw new InvalidArgumentException('A user cannot follow themselves');
    }

    $statement = $database->prepare('SELECT uuid FROM users WHERE uuid IN (?, ?)');
    $statement->execute([$uuidA, $uuidB]);
    $users = array_unique($statement->fetchAll(PDO::FETCH_COLUMN));

    if (count($users) !== 2) {
        throw new InvalidArgumentException('Both users must exist');
    }
}

function isUserFollowing(PDO $database, string $uuidA, string $uuidB): bool
{
    if ($uuidA === $uuidB) {
        return false;
    }

    $statement = $database->prepare('SELECT uuid FROM users WHERE uuid IN (?, ?)');
    $statement->execute([$uuidA, $uuidB]);
    $users = array_unique($statement->fetchAll(PDO::FETCH_COLUMN));
    if (count($users) !== 2) {
        return false;
    }

    $rows = getFollowRows($database, [$uuidA, $uuidB]);
    if (!isset($rows[$uuidA], $rows[$uuidB])) {
        return false;
    }

    $aFollowsB = in_array($uuidB, decodeFollowList($rows[$uuidA]['followerOf']), true);
    $bListsA = in_array($uuidA, decodeFollowList($rows[$uuidB]['followedBy']), true);

    return $aFollowsB && $bListsA;
}

function withFollowTransaction(PDO $database, callable $operation): void
{
    $ownsTransaction = !$database->inTransaction();
    if ($ownsTransaction) {
        $database->beginTransaction();
    }

    try {
        $operation();
        if ($ownsTransaction) {
            $database->commit();
        }
    } catch (Throwable $exception) {
        if ($ownsTransaction && $database->inTransaction()) {
            $database->rollBack();
        }
        throw $exception;
    }
}

function ensureFollowEntries(PDO $database, array $uuids): void
{
    sort($uuids, SORT_STRING);
    $statement = $database->prepare(
        "INSERT INTO follows (uuid, followerOf, followedBy)
         VALUES (?, '[]', '[]')
         ON DUPLICATE KEY UPDATE uuid = uuid"
    );

    foreach ($uuids as $uuid) {
        $statement->execute([$uuid]);
    }
}

function saveFollowList(PDO $database, string $uuid, string $column, array $list): void
{
    if ($column !== 'followerOf' && $column !== 'followedBy') {
        throw new InvalidArgumentException('Invalid follow list column');
    }

    $statement = $database->prepare(
        "UPDATE follows
         SET {$column} = :followList, updatedAt = CURRENT_TIMESTAMP
         WHERE uuid = :uuid"
    );
    $statement->execute([
        ':followList' => json_encode($list, JSON_THROW_ON_ERROR),
        ':uuid' => $uuid,
    ]);
}

function followUser(PDO $database, string $uuidA, string $uuidB): void
{
    withFollowTransaction($database, static function () use ($database, $uuidA, $uuidB): void {
        assertFollowUsersExist($database, $uuidA, $uuidB);
        ensureFollowEntries($database, [$uuidA, $uuidB]);
        $rows = getFollowRows($database, [$uuidA, $uuidB], true);

        $aFollows = decodeFollowList($rows[$uuidA]['followerOf']);
        if (!in_array($uuidB, $aFollows, true)) {
            $aFollows[] = $uuidB;
        }

        $bFollowers = decodeFollowList($rows[$uuidB]['followedBy']);
        if (!in_array($uuidA, $bFollowers, true)) {
            $bFollowers[] = $uuidA;
        }

        saveFollowList($database, $uuidA, 'followerOf', $aFollows);
        saveFollowList($database, $uuidB, 'followedBy', $bFollowers);
    });
}

function unfollowUser(PDO $database, string $uuidA, string $uuidB): void
{
    withFollowTransaction($database, static function () use ($database, $uuidA, $uuidB): void {
        assertFollowUsersExist($database, $uuidA, $uuidB);
        $rows = getFollowRows($database, [$uuidA, $uuidB], true);
        if (!isset($rows[$uuidA], $rows[$uuidB])) {
            return;
        }

        $aFollows = array_values(array_filter(
            decodeFollowList($rows[$uuidA]['followerOf']),
            static fn(string $uuid): bool => $uuid !== $uuidB
        ));
        $bFollowers = array_values(array_filter(
            decodeFollowList($rows[$uuidB]['followedBy']),
            static fn(string $uuid): bool => $uuid !== $uuidA
        ));

        saveFollowList($database, $uuidA, 'followerOf', $aFollows);
        saveFollowList($database, $uuidB, 'followedBy', $bFollowers);
    });
}

function sendFollowResponse(array $body, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($body);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
$action = $_GET['action'] ?? null;

if (
    ($method !== 'GET' && $method !== 'POST') ||
    ($method === 'GET' && $action !== null) ||
    ($method === 'POST' && (!is_string($action) || !in_array($action, ['follow', 'unfollow'], true)))
) {
    header('Allow: GET, POST');
    sendFollowResponse(['success' => false, 'error' => 'Invalid request'], 405);
}

$targetUsername = $_GET['target_username'] ?? null;
if (!is_string($targetUsername) || trim($targetUsername) === '') {
    sendFollowResponse(['success' => false, 'error' => 'A target username is required'], 400);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        sendFollowResponse(['success' => false, 'error' => 'Authentication required'], 401);
    }

    $targetUuid = getUuidForUsername($database, trim($targetUsername));
    if ($targetUuid === null) {
        sendFollowResponse(['success' => false, 'error' => 'Target user not found'], 404);
    }

    if ($method === 'GET') {
        sendFollowResponse([
            'success' => true,
            'following' => isUserFollowing($database, (string)$user['uuid'], $targetUuid),
        ]);
    }

    $userUuid = (string)$user['uuid'];
    if ($userUuid === $targetUuid) {
        sendFollowResponse(['success' => false, 'error' => 'A user cannot follow themselves'], 400);
    }

    $alreadyFollowing = isUserFollowing($database, $userUuid, $targetUuid);
    if ($action === 'follow') {
        if ($alreadyFollowing) {
            sendFollowResponse(['success' => false, 'error' => 'Already following this user'], 409);
        }
        followUser($database, $userUuid, $targetUuid);
    } else {
        if (!$alreadyFollowing) {
            sendFollowResponse(['success' => false, 'error' => 'Not following this user'], 409);
        }
        unfollowUser($database, $userUuid, $targetUuid);
    }

    sendFollowResponse([
        'success' => true,
        'following' => isUserFollowing($database, $userUuid, $targetUuid),
    ]);
} catch (Throwable $exception) {
    error_log('Follows endpoint error: ' . $exception->getMessage());
    sendFollowResponse(['success' => false, 'error' => 'Unable to update follow status'], 500);
}
