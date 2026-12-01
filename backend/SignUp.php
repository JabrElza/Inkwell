<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Language.php';
require_once __DIR__ . '/Response.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    sendTextResponse([
        'success : false',
        'error : Request method must be POST'
    ]);
}

$firstName = isset($_POST['first_name']) && is_string($_POST['first_name'])
    ? trim($_POST['first_name'])
    : '';

$lastName = isset($_POST['last_name']) && is_string($_POST['last_name'])
    ? trim($_POST['last_name'])
    : '';

$username = isset($_POST['username']) && is_string($_POST['username'])
    ? trim($_POST['username'])
    : '';

$email = isset($_POST['email']) && is_string($_POST['email'])
    ? trim($_POST['email'])
    : '';

$password = isset($_POST['password']) && is_string($_POST['password'])
    ? $_POST['password']
    : '';

$accountType = isset($_POST['account_type']) && is_string($_POST['account_type'])
    ? strtolower(trim($_POST['account_type']))
    : '';

if (
    $firstName === '' ||
    $lastName === '' ||
    $username === '' ||
    $email === '' ||
    $password === ''
) {
    sendTextResponse([
        'success : false',
        'error : All fields are required'
    ]);
}

if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    sendTextResponse([
        'success : false',
        'error : A valid email address is required'
    ]);
}

if (strlen($password) < 8) {
    sendTextResponse([
        'success : false',
        'error : Password must be at least 8 characters long'
    ]);
}

if ($accountType !== 'author' && $accountType !== 'reader') {
    sendTextResponse([
        'success : false',
        'error : Invalid account type'
    ]);
}

try {
    $database = getDatabaseConnection();

    // Check whether this email already belongs to an account.
    $statement = $database->prepare(
        'SELECT uuid FROM users WHERE email = :email LIMIT 1'
    );

    $statement->execute([
        ':email' => $email
    ]);

    if ($statement->fetch() !== false) {
        sendTextResponse([
            'success : false',
            'error : Email address is already in use'
        ]);
    }

    // Check whether this username already belongs to an account.
    $statement = $database->prepare(
        'SELECT uuid FROM users WHERE username = :username LIMIT 1'
    );

    $statement->execute([
        ':username' => $username
    ]);

    if ($statement->fetch() !== false) {
        sendTextResponse([
            'success : false',
            'error : Username is already in use'
        ]);
    }

    // Generate UUID v4.
    $data = random_bytes(16);

    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);

    $uuid = vsprintf(
        '%s%s-%s-%s-%s-%s%s%s',
        str_split(bin2hex($data), 4)
    );

    // Never store the plain-text password.
    $hashedPassword = password_hash($password, PASSWORD_DEFAULT);

    if ($hashedPassword === false) {
        throw new RuntimeException('Unable to hash password');
    }

    $language = resolveAcceptedLanguage(
        isset($_SERVER['HTTP_ACCEPT_LANGUAGE']) && is_string($_SERVER['HTTP_ACCEPT_LANGUAGE'])
            ? $_SERVER['HTTP_ACCEPT_LANGUAGE']
            : null
    );

    $statement = $database->prepare(
           'INSERT INTO users (uuid, email, username, password, firstName, lastName, language)
            VALUES (:uuid, :email, :username, :password, :firstName, :lastName, :language)'
    );

    $statement->execute([
        ':uuid' => $uuid,
        ':email' => $email,
        ':username' => $username,
        ':password' => $hashedPassword,
        ':firstName' => $firstName,
        ':lastName' => $lastName,
        ':language' => $language,
    ]);

    /*
     * Immediately authenticate the new account.
     * This lets the frontend enter the protected /home page.
     */
    $token = createSession($database, $uuid);
    setSessionCookie($token);

    sendTextResponse([
        'success : true'
    ]);

} catch (Throwable $exception) {
    error_log('SignUp error: ' . $exception->getMessage());

    sendTextResponse([
        'success : false',
        'error : An unexpected error occurred'
    ]);
}