<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

try {
	$user = findSessionUser(getDatabaseConnection(), getSessionToken());
	if ($user === null) {
		sendTextResponse(['success : true', 'guest : true']);
	}

	sendTextResponse([
		'success : true',
		'guest : false',
		'username : "' . $user['username'] . '"',
		'language : "' . ($user['language'] ?? 'en-US') . '"',
	]);
} catch (Throwable $exception) {
	error_log('Session error: ' . $exception->getMessage());
	sendTextResponse(['success : false', 'guest : true']);
}
