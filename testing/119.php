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

const TEST_USERS = [
    [
        'username' => 'DrMagnus',
        'email' => 'MagnusHirschfeld@necromancy.edu',
        'password' => 'RisenFromSlumber',
        'firstName' => 'Magnus',
        'lastName' => 'Hirschfeld',
        'language' => 'de-DE',
    ],
    [
        'username' => 'uncreativeusername',
        'email' => 'hburgher@cook.in',
        'password' => 'YOUSHALLPASS',
        'firstName' => 'Hamm',
        'lastName' => 'Burgher',
        'language' => 'en-US',
    ],
];

$database = null;
$stage = 'connecting to the database';

try {
    $database = getDatabaseConnection();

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

    $userStatement = $database->prepare(
        'SELECT uuid, email, username, password, language
         FROM users
         WHERE username = :username
         LIMIT 1'
    );
    $emailStatement = $database->prepare(
        'SELECT uuid, email, username, password, language
         FROM users
         WHERE email = :email
         LIMIT 1'
    );
    $results = [];

    foreach (TEST_USERS as $testUser) {
        $stage = 'finding ' . $testUser['username'];
        $userStatement->execute([':username' => $testUser['username']]);
        $user = $userStatement->fetch();

        if ($user === false) {
            $emailStatement->execute([':email' => $testUser['email']]);
            $user = $emailStatement->fetch();
        }

        if ($user === false) {
            $stage = 'creating ' . $testUser['username'];
            $uuidBytes = random_bytes(16);
            $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
            $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
            $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));
            $passwordHash = password_hash($testUser['password'], PASSWORD_DEFAULT);
            if ($passwordHash === false) {
                throw new RuntimeException('Unable to hash test user password');
            }

            $database->prepare(
                'INSERT INTO users (uuid, email, username, password, firstName, lastName, language)
                 VALUES (:uuid, :email, :username, :password, :firstName, :lastName, :language)'
            )->execute([
                ':uuid' => $uuid,
                ':email' => $testUser['email'],
                ':username' => $testUser['username'],
                ':password' => $passwordHash,
                ':firstName' => $testUser['firstName'],
                ':lastName' => $testUser['lastName'],
                ':language' => $testUser['language'],
            ]);
            $action = 'created';
        } else {
            $stage = 'updating ' . $testUser['username'];
            $uuid = (string)$user['uuid'];
            $passwordMatches = is_string($user['password'])
                && password_verify($testUser['password'], $user['password']);
            $changes = [];

            if ((string)$user['email'] !== $testUser['email']) {
                $changes[] = 'email';
            }
            if ((string)$user['username'] !== $testUser['username']) {
                $changes[] = 'username';
            }
            if (!$passwordMatches) {
                $changes[] = 'password';
            }
            if ((string)$user['language'] !== $testUser['language']) {
                $changes[] = 'language';
            }

            if ($changes !== []) {
                $passwordHash = $passwordMatches
                    ? (string)$user['password']
                    : password_hash($testUser['password'], PASSWORD_DEFAULT);
                if ($passwordHash === false) {
                    throw new RuntimeException('Unable to hash test user password');
                }

                $database->prepare(
                    'UPDATE users
                     SET email = :email,
                         username = :username,
                         password = :password,
                         language = :language
                     WHERE uuid = :uuid'
                )->execute([
                    ':uuid' => $uuid,
                    ':email' => $testUser['email'],
                    ':username' => $testUser['username'],
                    ':password' => $passwordHash,
                    ':language' => $testUser['language'],
                ]);
            }

            $action = $changes === [] ? 'unchanged' : 'updated';
        }

        $stage = 'ensuring the profile exists for ' . $testUser['username'];
        $database->prepare(
            'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)
             ON DUPLICATE KEY UPDATE description = description'
        )->execute([
            ':uuid' => $uuid,
            ':description' => 'Language feature test account.',
        ]);

        $results[] = [
            'action' => $action,
            'uuid' => $uuid,
            'username' => $testUser['username'],
            'email' => $testUser['email'],
            'language' => $testUser['language'],
        ];
    }

    $database->commit();

    sendJsonResponse([
        'success' => true,
        'users' => $results,
    ]);
} catch (Throwable $exception) {
    if ($database !== null && $database->inTransaction()) {
        $database->rollBack();
    }

    error_log("Testing/119.php failed at stage \"$stage\": " . $exception->getMessage());
    http_response_code(500);
    sendJsonResponse([
        'success' => false,
        'error' => "Unable to ensure test users at stage \"$stage\"",
    ]);
}
