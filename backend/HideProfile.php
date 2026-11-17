<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function sendHideProfileResponse(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    sendHideProfileResponse(['success' => false, 'error' => 'Method not allowed'], 405);
}

// Use the same CSRF protection as ChangeProfile.php.
requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        sendHideProfileResponse(['success' => false, 'error' => 'Not signed in'], 401);
    }

    // Existing setProfileHidden() sends URLSearchParams with String(hidden):
    // "true" to hide and "false" to make visible. Also accept the older 1/0 form.
    $value = $_POST['hidden'] ?? $_POST['isHidden'] ?? null;
    if (!is_string($value) || !in_array($value, ['true', 'false', '1', '0'], true)) {
        sendHideProfileResponse([
            'success' => false,
            'error' => 'hidden must be true, false, 1, or 0',
        ], 400);
    }

    $hidden = $value === 'true' || $value === '1';

    // Only the authenticated owner's visibility can be changed. Preserve all
    // other profile fields, and create the profile row if it does not exist yet.
    $statement = $database->prepare(
        'INSERT INTO profiles (uuid, isHidden)
         VALUES (:uuid, :isHidden)
         ON DUPLICATE KEY UPDATE isHidden = :newIsHidden'
    );
    $statement->execute([
        ':uuid' => $user['uuid'],
        ':isHidden' => (int)$hidden,
        ':newIsHidden' => (int)$hidden,
    ]);

    sendHideProfileResponse([
        'success' => true,
        'hidden' => $hidden,
        'isHidden' => $hidden,
    ]);
} catch (Throwable $exception) {
    error_log('HideProfile error: ' . $exception->getMessage());
    sendHideProfileResponse([
        'success' => false,
        'error' => 'Unable to update profile privacy',
    ], 500);
}
