<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

try {
	$user = findSessionUser(getDatabaseConnection(), getSessionToken());
	if ($user === null) {
		sendTextResponse(['guest : true']);
	}

	sendTextResponse([
		'guest : false',
		'username : "' . $user['username'] . '"',
	]);
} catch (Throwable $exception) {
	sendTextResponse(['guest : true']);
}
