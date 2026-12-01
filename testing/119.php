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

const USERNAME = 'DrMagnus';
const EMAIL = 'MagnusHirschfeld@necromancy.edu';
const PASSWORD = 'RisenFromSlumber';
const LANGUAGE = 'de-DE';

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

    $stage = 'finding the test user';
    $userStatement = $database->prepare(
        'SELECT uuid, email, username, password, language
         FROM users
         WHERE username = :username
         LIMIT 1'
    );
    $userStatement->execute([':username' => USERNAME]);
    $user = $userStatement->fetch();

    if ($user === false) {
        $emailStatement = $database->prepare(
            'SELECT uuid, email, username, password, language
             FROM users
             WHERE email = :email
             LIMIT 1'
        );
        $emailStatement->execute([':email' => EMAIL]);
        $user = $emailStatement->fetch();
    }

    $database->beginTransaction();

    if ($user === false) {
        $stage = 'creating the test user';
        $uuidBytes = random_bytes(16);
        $uuidBytes[6] = chr((ord($uuidBytes[6]) & 0x0f) | 0x40);
        $uuidBytes[8] = chr((ord($uuidBytes[8]) & 0x3f) | 0x80);
        $uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($uuidBytes), 4));
        $passwordHash = password_hash(PASSWORD, PASSWORD_DEFAULT);
        if ($passwordHash === false) {
            throw new RuntimeException('Unable to hash test user password');
        }

        $database->prepare(
            'INSERT INTO users (uuid, email, username, password, firstName, lastName, language)
             VALUES (:uuid, :email, :username, :password, :firstName, :lastName, :language)'
        )->execute([
            ':uuid' => $uuid,
            ':email' => EMAIL,
            ':username' => USERNAME,
            ':password' => $passwordHash,
            ':firstName' => 'Magnus',
            ':lastName' => 'Hirschfeld',
            ':language' => LANGUAGE,
        ]);
        $action = 'created';
    } else {
        $stage = 'updating the test user';
        $uuid = (string)$user['uuid'];
        $passwordMatches = is_string($user['password'])
            && password_verify(PASSWORD, $user['password']);
        $changes = [];

        if ((string)$user['email'] !== EMAIL) {
            $changes[] = 'email';
        }
        if ((string)$user['username'] !== USERNAME) {
            $changes[] = 'username';
        }
        if (!$passwordMatches) {
            $changes[] = 'password';
        }
        if ((string)$user['language'] !== LANGUAGE) {
            $changes[] = 'language';
        }

        if ($changes !== []) {
            $passwordHash = $passwordMatches
                ? (string)$user['password']
                : password_hash(PASSWORD, PASSWORD_DEFAULT);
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
                ':email' => EMAIL,
                ':username' => USERNAME,
                ':password' => $passwordHash,
                ':language' => LANGUAGE,
            ]);
        }

        $action = $changes === [] ? 'unchanged' : 'updated';
    }

    $stage = 'ensuring the test user profile exists';
    $database->prepare(
        'INSERT INTO profiles (uuid, description) VALUES (:uuid, :description)
         ON DUPLICATE KEY UPDATE description = description'
    )->execute([
        ':uuid' => $uuid,
        ':description' => 'Language feature test account.',
    ]);

    $database->commit();

    sendJsonResponse([
        'success' => true,
        'action' => $action,
        'user' => [
            'uuid' => $uuid,
            'username' => USERNAME,
            'email' => EMAIL,
            'language' => LANGUAGE,
        ],
    ]);
} catch (Throwable $exception) {
    if ($database !== null && $database->inTransaction()) {
        $database->rollBack();
    }

    error_log("Testing/119.php failed at stage \"$stage\": " . $exception->getMessage());
    http_response_code(500);
    sendJsonResponse([
        'success' => false,
        'error' => "Unable to ensure DrMagnus at stage \"$stage\"",
    ]);
}
