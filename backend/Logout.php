<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';

// State-changing action must not be reachable via a simple cross-site GET (CSRF).
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
	sendTextResponse(['success : false']);
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
	$success = deleteSession(getDatabaseConnection(), getSessionToken());
	clearSessionCookie();
	sendTextResponse(['success : ' . ($success ? 'true' : 'false')]);
} catch (Throwable $exception) {
	error_log('Logout error: ' . $exception->getMessage());
	clearSessionCookie();
	sendTextResponse(['success : false']);
}
