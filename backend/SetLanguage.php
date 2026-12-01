<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Language.php';
require_once __DIR__ . '/Response.php';

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    sendTextResponse([
        'success : false',
        'error : Request method must be POST',
    ]);
}

requireCsrfToken();

$language = isset($_POST['language']) && is_string($_POST['language'])
    ? trim($_POST['language'])
    : '';
$normalizedLanguage = normalizeLanguage($language);

if ($normalizedLanguage === null || !in_array($normalizedLanguage, SUPPORTED_LANGUAGES, true)) {
    http_response_code(400);
    sendTextResponse([
        'success : false',
        'error : Unsupported language',
    ]);
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        http_response_code(401);
        sendTextResponse([
            'success : false',
            'error : Not signed in',
        ]);
    }

    $statement = $database->prepare(
        'UPDATE users SET language = :language WHERE uuid = :uuid'
    );
    $statement->execute([
        ':language' => $normalizedLanguage,
        ':uuid' => $user['uuid'],
    ]);

    sendTextResponse([
        'success : true',
        'language : "' . $normalizedLanguage . '"',
    ]);
} catch (Throwable $exception) {
    error_log('SetLanguage error: ' . $exception->getMessage());
    http_response_code(500);
    sendTextResponse([
        'success : false',
        'error : Unable to update language',
    ]);
}
