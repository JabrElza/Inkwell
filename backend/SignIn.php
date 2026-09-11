<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
	sendTextResponse(['success : false']);
}

$email = isset($_POST['email']) && is_string($_POST['email']) ? trim($_POST['email']) : '';
$password = isset($_POST['password']) && is_string($_POST['password']) ? $_POST['password'] : '';

if ($email === '' || $password === '') {
	sendTextResponse(['success : false']);
}

try {
	$database = getDatabaseConnection();
	$statement = $database->prepare(
		'SELECT uuid, password FROM users WHERE email = :email LIMIT 1'
	);
	$statement->execute([':email' => $email]);
	$user = $statement->fetch();

	if ($user === false || !password_verify($password, $user['password'])) {
		sendTextResponse(['success : false']);
	}

	$token = createSession($database, $user['uuid']);
	setSessionCookie($token);
	sendTextResponse(['success : true', $token]);
} catch (Throwable $exception) {
	sendTextResponse(['success : false']);
}
