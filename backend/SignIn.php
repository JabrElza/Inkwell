<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

// Never matches a real password; used to keep verification time constant when no user is found.
const DUMMY_PASSWORD_HASH = '$2y$12$hwXEUA40vWYaYAM2GBINNeDRYzO4sf/2zDEIIP/QQBBpXuw4efi/2';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
	sendTextResponse(['success : false', 'error : Request method must be POST']);
}

$email = isset($_POST['email']) && is_string($_POST['email']) ? trim($_POST['email']) : '';
$password = isset($_POST['password']) && is_string($_POST['password']) ? $_POST['password'] : '';

if ($email === '' || $password === '') {
	sendTextResponse(['success : false', 'error : Email and password are required']);
}

try {
	$database = getDatabaseConnection();
	$statement = $database->prepare(
		'SELECT uuid, password FROM users WHERE email = :email LIMIT 1'
	);
	$statement->execute([':email' => $email]);
	$user = $statement->fetch();

	// Always hash-compare against something, even for a missing user, so response time can't reveal whether the email exists.
	$passwordHash = $user !== false ? $user['password'] : DUMMY_PASSWORD_HASH;
	$passwordValid = password_verify($password, $passwordHash);

	if ($user === false || !$passwordValid) {
		sendTextResponse(['success : false', 'error : Incorrect email or password']);
	}

	$token = createSession($database, $user['uuid']);
	setSessionCookie($token);
	sendTextResponse(['success : true']);
} catch (Throwable $exception) {
	// Log full detail server-side only; never expose exception internals to the client.
	error_log('SignIn error: ' . $exception->getMessage());
	sendTextResponse(['success : false', 'error : An unexpected error occurred']);
}
