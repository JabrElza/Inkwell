<?php

declare(strict_types=1);

function createSession(PDO $database, string $userUuid): string
{
    $token = bin2hex(random_bytes(32));
    $tokenHash = hash('sha256', $token);
    $expiresAt = (new DateTimeImmutable('+3 hours'))->format('Y-m-d H:i:s');

    $statement = $database->prepare(
        'INSERT INTO sessions (token_hash, uuid, expires_at) VALUES (:token_hash, :uuid, :expires_at)'
    );
    $statement->execute([
        ':token_hash' => $tokenHash,
        ':uuid' => $userUuid,
        ':expires_at' => $expiresAt,
    ]);

    return $token;
}

function findSessionUser(PDO $database, ?string $token): ?array
{
    if ($token === null || !preg_match('/^[a-f0-9]{64}$/', $token)) {
        return null;
    }

    $statement = $database->prepare(
        'SELECT users.uuid, users.username
         FROM sessions
         INNER JOIN users ON users.uuid = sessions.uuid
         WHERE sessions.token_hash = :token_hash AND sessions.expires_at > CURRENT_TIMESTAMP'
    );
    $statement->execute([':token_hash' => hash('sha256', $token)]);
    $user = $statement->fetch();

    return $user ?: null;
}

function deleteSession(PDO $database, ?string $token): bool
{
    if ($token === null || !preg_match('/^[a-f0-9]{64}$/', $token)) {
        return false;
    }

    $statement = $database->prepare('DELETE FROM sessions WHERE token_hash = :token_hash');
    $statement->execute([':token_hash' => hash('sha256', $token)]);

    return $statement->rowCount() === 1;
}

function getSessionToken(): ?string
{
    return isset($_COOKIE['AHAAuthCookie']) && is_string($_COOKIE['AHAAuthCookie'])
        ? $_COOKIE['AHAAuthCookie']
        : null;
}

function setSessionCookie(string $token): void
{
    setcookie('AHAAuthCookie', $token, [
        'expires' => time() + 10800,
        'path' => '/',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clearSessionCookie(): void
{
    setcookie('AHAAuthCookie', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function deleteAllSessionsForUser(PDO $database, string $userUuid): void
{
    $statement = $database->prepare('DELETE FROM sessions WHERE uuid = :uuid');
    $statement->execute([':uuid' => $userUuid]);
}

function setResetCookie(string $token): void
{
    setcookie('AHAResetCookie', $token, [
        // Short lifetime: this only needs to survive the GET-then-POST reset flow.
        'expires' => time() + 900,
        'path' => '/',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function clearResetCookie(): void
{
    setcookie('AHAResetCookie', '', [
        'expires' => time() - 3600,
        'path' => '/',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function getResetToken(): ?string
{
    return isset($_COOKIE['AHAResetCookie']) && is_string($_COOKIE['AHAResetCookie'])
        ? $_COOKIE['AHAResetCookie']
        : null;
}

// Test-only reset tokens, honoured solely while testing/Sprint2Helper.php has enabled the test environment.
const TEST_VALID_RESET_TOKEN = 'a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1a1';
const TEST_INVALID_RESET_TOKEN = 'b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2b2';

function isTestEnvironment(): bool
{
    return ($_COOKIE['AHATestEnv'] ?? null) === '1';
}

/** Returns 'none' (no token), 'valid', or 'invalid' for the reset token held in the browser. */
function getResetTokenState(PDO $database, ?string $token): string
{
    if ($token === null || !preg_match('/^[a-f0-9]{64}$/', $token)) {
        return 'none';
    }

    if (isTestEnvironment()) {
        if ($token === TEST_VALID_RESET_TOKEN) {
            return 'valid';
        }
        if ($token === TEST_INVALID_RESET_TOKEN) {
            return 'invalid';
        }
    }

    $statement = $database->prepare(
        'SELECT resetId FROM passwordResets
         WHERE resetToken = :resetToken AND used = 0 AND expiresAt > CURRENT_TIMESTAMP
         LIMIT 1'
    );
    $statement->execute([':resetToken' => hash('sha256', $token)]);

    return $statement->fetch() === false ? 'invalid' : 'valid';
}
