<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/../backend/Response.php';

try {
    $database = getDatabaseConnection();
    $database->beginTransaction();

    $database->exec(
        'CREATE TABLE IF NOT EXISTS users (
            uuid CHAR(36) NOT NULL PRIMARY KEY,
            email VARCHAR(255) NOT NULL UNIQUE,
            username VARCHAR(255) NOT NULL,
            password VARCHAR(255) NOT NULL,
            INDEX users_email_idx (email)
        ) ENGINE=InnoDB'
    );

    $database->exec(
        'CREATE TABLE IF NOT EXISTS sessions (
            token_hash CHAR(64) NOT NULL PRIMARY KEY,
            uuid VARCHAR(255) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            expires_at TIMESTAMP NOT NULL,
            INDEX sessions_uuid_idx (uuid),
            INDEX sessions_expires_at_idx (expires_at)
        ) ENGINE=InnoDB'
    );

    $database->exec('DELETE FROM sessions');
    $database->exec("DELETE FROM users WHERE email IN ('Sprint1Tester@gmail.com', 'SecondTester@gmail.com')");

    $users = [
        ['Sprint1Tester@gmail.com', 'Sprint1Tester'],
        ['SecondTester@gmail.com', 'SecondTester'],
    ];

    foreach ($users as [$email, $username]) {
        $database->prepare(
            'INSERT INTO users (uuid, email, username, password)
             VALUES (:uuid, :email, :username, :password)'
        )->execute([
            ':uuid' => bin2hex(random_bytes(16)),
            ':email' => $email,
            ':username' => $username,
            ':password' => password_hash('T3stp@ss', PASSWORD_DEFAULT),
        ]);
    }

    $database->commit();
    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    sendTextResponse(['success : false']);
}
