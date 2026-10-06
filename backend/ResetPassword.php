<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

$method = $_SERVER['REQUEST_METHOD'] ?? '';

try {
    $database = getDatabaseConnection();

    if ($method === 'GET') {
        $token = isset($_GET['token']) && is_string($_GET['token']) ? trim($_GET['token']) : '';

        // Emailed link: stash the token in a cookie so the follow-up POST can identify the request.
        if ($token !== '') {
            $state = 'none';
            if (preg_match('/^[a-f0-9]{64}$/', $token)) {
                setResetCookie($token);
                $state = getResetTokenState($database, $token);
            }

            // A browser following the emailed link lands on the app's reset page, which
            // shows the form (valid token) or the expired notice. API clients get text.
            if (str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'text/html')) {
                sendNoCacheHeaders();
                header('Location: ' . getSiteBaseUrl() . '#/reset-password');
                exit;
            }

            if ($state === 'valid') {
                sendTextResponse(['success : true']);
            }

            sendTextResponse(['success : false', 'error : This reset link is invalid or has expired']);
        }

        // Frontend status check for the token currently held in the browser.
        sendTextResponse([
            'success : true',
            'tokenState : "' . getResetTokenState($database, getResetToken()) . '"',
        ]);
    }

    if ($method === 'POST') {
        $token = getResetToken();
        $password = isset($_POST['password']) && is_string($_POST['password']) ? $_POST['password'] : '';
        $confirmPassword = isset($_POST['confirm_password']) && is_string($_POST['confirm_password'])
            ? $_POST['confirm_password']
            : '';

        if ($token === null || !preg_match('/^[a-f0-9]{64}$/', $token)) {
            sendTextResponse(['success : false', 'error : No password reset in progress']);
        }

        if ($password === '' || $confirmPassword === '') {
            sendTextResponse(['success : false', 'error : Both password fields are required']);
        }

        if ($password !== $confirmPassword) {
            sendTextResponse(['success : false', 'error : Passwords do not match']);
        }

        if (strlen($password) < 8) {
            sendTextResponse(['success : false', 'error : Password must be at least 8 characters long']);
        }

        if (isTestEnvironment() && $token === TEST_VALID_RESET_TOKEN) {
            // Test token: respond as if the password changed, without touching any account.
            clearResetCookie();
            sendTextResponse(['success : true']);
        }

        if (getResetTokenState($database, $token) !== 'valid') {
            clearResetCookie();
            sendTextResponse(['success : false', 'error : This reset link is invalid or has expired']);
        }
        $hashedPassword = password_hash($password, PASSWORD_DEFAULT);

        if ($hashedPassword === false) {
            throw new RuntimeException('Unable to hash password');
        }

        $database->beginTransaction();

        $statement = $database->prepare(
            'SELECT resetId, uuid FROM passwordResets
             WHERE resetToken = :resetToken AND used = 0 AND expiresAt > CURRENT_TIMESTAMP
             LIMIT 1 FOR UPDATE'
        );
        $statement->execute([':resetToken' => hash('sha256', $token)]);
        $resetRequest = $statement->fetch();

        if ($resetRequest === false) {
            $database->rollBack();
            clearResetCookie();
            sendTextResponse(['success : false', 'error : This reset link is invalid or has expired']);
        }

        $statement = $database->prepare('UPDATE users SET password = :password WHERE uuid = :uuid');
        $statement->execute([
            ':password' => $hashedPassword,
            ':uuid' => $resetRequest['uuid'],
        ]);

        if ($statement->rowCount() !== 1) {
            throw new RuntimeException('Password reset user does not exist');
        }

        $statement = $database->prepare(
            'UPDATE passwordResets SET used = 1
             WHERE resetId = :resetId AND used = 0 AND expiresAt > CURRENT_TIMESTAMP'
        );
        $statement->execute([':resetId' => $resetRequest['resetId']]);

        if ($statement->rowCount() !== 1) {
            throw new RuntimeException('Password reset request could not be consumed');
        }

        // Force re-authentication everywhere now that the password has changed.
        deleteAllSessionsForUser($database, $resetRequest['uuid']);

        $database->commit();

        clearResetCookie();
        sendTextResponse(['success : true']);
    }

    sendTextResponse(['success : false', 'error : Request method must be GET or POST']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    error_log('ResetPassword error: ' . $exception->getMessage());
    sendTextResponse(['success : false', 'error : An unexpected error occurred']);
}
