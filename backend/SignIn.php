<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Language.php';
require_once __DIR__ . '/Response.php';

// Never matches a real password; used to keep verification time constant when no user is found.
const DUMMY_PASSWORD_HASH = '$2y$12$hwXEUA40vWYaYAM2GBINNeDRYzO4sf/2zDEIIP/QQBBpXuw4efi/2';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
	sendTextResponse(['success : false', 'error : Request method must be POST']);
}

$email = isset($_POST['email']) && is_string($_POST['email']) ? trim($_POST['email']) : '';
$password = isset($_POST['password']) && is_string($_POST['password']) ? $_POST['password'] : '';
$isRegistrationRequest = array_key_exists('first_name', $_POST)
	|| array_key_exists('last_name', $_POST)
	|| array_key_exists('username', $_POST);

if ($email === '' || $password === '') {
	sendTextResponse(['success : false', 'error : Email and password are required']);
}

try {
	$database = getDatabaseConnection();

	// The deployed contract historically accepts account creation through SignIn.php.
	// Keep that compatibility while the frontend uses the dedicated SignUp.php endpoint.
	if ($isRegistrationRequest) {
		$firstName = isset($_POST['first_name']) && is_string($_POST['first_name'])
			? trim($_POST['first_name'])
			: '';
		$lastName = isset($_POST['last_name']) && is_string($_POST['last_name'])
			? trim($_POST['last_name'])
			: '';
		$username = isset($_POST['username']) && is_string($_POST['username'])
			? trim($_POST['username'])
			: '';

		if ($firstName === '' || $lastName === '' || $username === '') {
			sendTextResponse(['success : false', 'error : All fields are required']);
		}
		if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
			sendTextResponse(['success : false', 'error : A valid email address is required']);
		}
		if (strlen($password) < 8) {
			sendTextResponse(['success : false', 'error : Password must be at least 8 characters long']);
		}

		$statement = $database->prepare(
			'SELECT uuid FROM users WHERE email = :email OR username = :username LIMIT 1'
		);
		$statement->execute([':email' => $email, ':username' => $username]);
		if ($statement->fetch() !== false) {
			sendTextResponse(['success : false', 'error : Email address or username is already in use']);
		}

		$passwordHash = password_hash($password, PASSWORD_DEFAULT);
		if ($passwordHash === false) {
			throw new RuntimeException('Unable to hash password');
		}

		$data = random_bytes(16);
		$data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
		$data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
		$uuid = vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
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
			':password' => $passwordHash,
			':firstName' => $firstName,
			':lastName' => $lastName,
			':language' => $language,
		]);

		$token = createSession($database, $uuid);
		setSessionCookie($token);
		sendTextResponse(['success : true']);
	}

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
