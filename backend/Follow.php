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

function getFollowers(PDO $database, string $uuid): array
{
    $statement = $database->prepare('SELECT followerOf FROM follows WHERE uuid = :uuid LIMIT 1');
    $statement->execute([':uuid' => $uuid]);
    $list = $statement->fetchColumn();

    return $list === false ? [] : decodeFollowList($list);
}

function getFollowedUsers(PDO $database, string $uuid): array
{
    $statement = $database->prepare('SELECT followedBy FROM follows WHERE uuid = :uuid LIMIT 1');
    $statement->execute([':uuid' => $uuid]);
    $list = $statement->fetchColumn();

    return $list === false ? [] : decodeFollowList($list);
}

function getPublishedStoriesFromFollowedUsers(PDO $database, string $uuid): array
{
    $followedUuids = array_values(array_unique(getFollowers($database, $uuid)));
    if ($followedUuids === []) {
        return [];
    }

    $placeholders = implode(', ', array_fill(0, count($followedUuids), '?'));
    $statement = $database->prepare(
        "SELECT storyTitle
         FROM stories
         WHERE createdBy IN ({$placeholders}) AND status = 'published'
         ORDER BY storyId"
    );
    $statement->execute($followedUuids);

    return array_map('strval', $statement->fetchAll(PDO::FETCH_COLUMN));
}

function getUsernamesForUuids(PDO $database, array $uuids): array
{
    $usernames = [];
    $seenUuids = [];
    foreach ($uuids as $uuid) {
        if (isset($seenUuids[$uuid])) {
            continue;
        }
        $seenUuids[$uuid] = true;

        $statement = $database->prepare('SELECT username FROM users WHERE uuid = :uuid LIMIT 1');
        $statement->execute([':uuid' => $uuid]);
        $username = $statement->fetchColumn();
        if ($username === false) {
            throw new RuntimeException('Cannot retrieve username');
        }
        $usernames[] = (string)$username;
    }

    return $usernames;
}

function sendFollowResponse(array $body, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    echo json_encode($body, JSON_THROW_ON_ERROR);
    exit;
}

function runFollowEndpoint(): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? '';
    if ($method !== 'GET' && $method !== 'POST') {
        header('Allow: GET, POST');
        sendFollowResponse(['success' => false, 'error' => 'Method not allowed, use GET or POST'], 405);
    }

    if ($method === 'POST') {
        requireCsrfToken();
    }

    $routeKeys = ['target_username', 'followers_of', 'followed_by', 'follow_feed'];
    $allowedQueryKeys = $method === 'GET' ? $routeKeys : ['target_username', 'action'];
    $providedRouteKeys = array_values(array_filter(
        $routeKeys,
        static fn(string $key): bool => array_key_exists($key, $_GET)
    ));
    $hasUnknownQueryKey = array_diff(array_keys($_GET), $allowedQueryKeys) !== [];

    if (
        count($providedRouteKeys) !== 1 ||
        $hasUnknownQueryKey ||
        ($method === 'POST' && $providedRouteKeys[0] !== 'target_username')
    ) {
        sendFollowResponse(['success' => false, 'error' => 'Undefined query'], 400);
    }

    $route = $providedRouteKeys[0];
    if ($method === 'POST') {
        $action = $_GET['action'] ?? null;
        if (!is_string($action) || !in_array($action, ['follow', 'unfollow'], true)) {
            sendFollowResponse(['success' => false, 'error' => 'Undefined action'], 400);
        }
    } else {
        $action = null;
    }

    $username = $_GET[$route] ?? null;
    if (!is_string($username) || trim($username) === '') {
        sendFollowResponse(['success' => false, 'error' => 'Cannot retrieve username'], 400);
    }

    try {
        $database = getDatabaseConnection();
        $user = findSessionUser($database, getSessionToken());
        if ($user === null) {
            sendFollowResponse(['success' => false, 'error' => 'Not logged in'], 401);
        }

        $targetUuid = getUuidForUsername($database, trim($username));
        if ($targetUuid === null) {
            sendFollowResponse(['success' => false, 'error' => 'Cannot retrieve username'], 404);
        }

        $userUuid = (string)$user['uuid'];
        if ($route !== 'target_username' && $targetUuid !== $userUuid) {
            sendFollowResponse(['success' => false, 'error' => 'Cannot access data for other users'], 403);
        }

        if ($route === 'followers_of') {
            sendFollowResponse([
                'success' => true,
                'followers_of' => getUsernamesForUuids($database, getFollowedUsers($database, $targetUuid)),
            ]);
        }

        if ($route === 'followed_by') {
            sendFollowResponse([
                'success' => true,
                'followed_by' => getUsernamesForUuids($database, getFollowers($database, $targetUuid)),
            ]);
        }

        if ($route === 'follow_feed') {
            sendFollowResponse([
                'success' => true,
                'follow_feed' => getPublishedStoriesFromFollowedUsers($database, $targetUuid),
            ]);
        }

        if ($method === 'GET') {
            sendFollowResponse([
                'success' => true,
                'following' => isUserFollowing($database, $userUuid, $targetUuid),
            ]);
        }

        if ($userUuid === $targetUuid) {
            sendFollowResponse(['success' => false, 'error' => 'Cannot follow yourself'], 400);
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
        sendFollowResponse(['success' => false, 'error' => 'Unable to process follow request'], 500);
    }
}

if (isset($_SERVER['SCRIPT_FILENAME']) && realpath($_SERVER['SCRIPT_FILENAME']) === __FILE__) {
    runFollowEndpoint();
}
