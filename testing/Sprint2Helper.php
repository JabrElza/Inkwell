<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/Auth.php';
require_once __DIR__ . '/../backend/Response.php';

/**
 * Sprint 2 test helper.
 *   ?a=test | ?a=clear                          enable / disable the test environment
 *   ?q=setResetPassToken | ?q=setInvalidResetPassToken   set a fake valid / invalid reset token
 */
function setHelperCookie(string $name, string $value, int $expires): void
{
    setcookie($name, $value, [
        'expires' => $expires,
        'path' => '/',
        'secure' => isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

$action = isset($_GET['a']) && is_string($_GET['a']) ? $_GET['a'] : '';
$query = isset($_GET['q']) && is_string($_GET['q']) ? $_GET['q'] : '';

if ($action === 'test') {
    setHelperCookie('AHATestEnv', '1', time() + 3600);
    sendTextResponse(['success : true']);
}

if ($action === 'clear') {
    setHelperCookie('AHATestEnv', '', time() - 3600);
    clearResetCookie();
    sendTextResponse(['success : true']);
}

if ($query === 'setResetPassToken' || $query === 'setInvalidResetPassToken') {
    if (!isTestEnvironment()) {
        sendTextResponse(['success : false', 'error : Run Sprint2Helper.php?a=test first']);
    }

    setResetCookie($query === 'setResetPassToken' ? TEST_VALID_RESET_TOKEN : TEST_INVALID_RESET_TOKEN);
    sendTextResponse(['success : true']);
}

sendTextResponse(['success : false', 'error : Unknown helper request']);
