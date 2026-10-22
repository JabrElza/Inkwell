<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendTextResponse(['success : false', 'error : Request method must be POST']);
}

$email = isset($_POST['email']) && is_string($_POST['email']) ? trim($_POST['email']) : '';

if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendTextResponse(['success : false', 'error : A valid email address is required']);
}

try {
    $database = getDatabaseConnection();

    $statement = $database->prepare(
        'SELECT uuid, username FROM users WHERE email = :email LIMIT 1'
    );
    $statement->execute([':email' => $email]);
    $user = $statement->fetch();

    // Always respond success regardless of whether the email belongs to an
    // account, so this endpoint can't be used to enumerate registered users.
    if ($user !== false) {
        $token = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $token);
        $expiresAt = (new DateTimeImmutable('+24 hours'))->format('Y-m-d H:i:s');

        $database->beginTransaction();

        $statement = $database->prepare(
            'INSERT INTO passwordResets (uuid, resetToken, used, createdAt, expiresAt)
             VALUES (:uuid, :resetToken, 0, CURRENT_TIMESTAMP, :expiresAt)'
        );
        $statement->execute([
            ':uuid' => $user['uuid'],
            ':resetToken' => $tokenHash,
            ':expiresAt' => $expiresAt,
        ]);

        $link = getSiteBaseUrl() . 'backend/ResetPassword.php?token=' . $token;

        $subject = 'Your password reset link!';
        $body = "Hello {$user['username']},\n\n"
            . "It seems you made a request to change your password because you forgot your old one! "
            . "No worries. If you are the one who sent that request, then click on this link "
            . "(or paste it into your URL bar and hit enter) and just type your new password -\n{$link}\n\n"
            . "This link will expire about 24 hours after you've received it. If you did not send us "
            . "a reset request, then contact us as there may have been an issue. Either way, thanks for "
            . "using our app!\n\n"
            . "Regards,\n"
            . "The Inkwell Team";

        $headers = "From: The Inkwell Team <no-reply@aptitude.cse.buffalo.edu>\r\n"
            . "Content-Type: text/plain; charset=utf-8";

        if (!mail($email, $subject, $body, $headers)) {
            $database->rollBack();
            error_log('RequestPasswordReset error: password reset email could not be sent');
            sendTextResponse(['success : false', 'error : Unable to send password reset email']);
        }

        $database->commit();
    }

    sendTextResponse(['success : true']);
} catch (Throwable $exception) {
    if (isset($database) && $database->inTransaction()) {
        $database->rollBack();
    }

    error_log('RequestPasswordReset error: ' . $exception->getMessage());
    sendTextResponse(['success : false', 'error : An unexpected error occurred']);
}
