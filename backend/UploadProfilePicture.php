<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ProfilePictureStorage.php';

header('Content-Type: application/json; charset=utf-8');

function pictureResponse(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

function pictureIniBytes(string $value): int
{
    $value = trim($value);
    $number = (int) $value;
    $unit = strtolower(substr($value, -1));
    return match ($unit) {
        'g' => $number * 1024 * 1024 * 1024,
        'm' => $number * 1024 * 1024,
        'k' => $number * 1024,
        default => $number,
    };
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    pictureResponse(405, ['success' => false, 'error' => 'Method not allowed']);
}

requireCsrfToken();

// PHP empties both form fields and files when the entire request exceeds post_max_size.
if (empty($_POST) && empty($_FILES)
    && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > pictureIniBytes((string) ini_get('post_max_size'))) {
    pictureResponse(400, ['success' => false, 'error' => 'Profile picture must be 2 MB or smaller']);
}

$newPath = null;
try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        pictureResponse(401, ['success' => false, 'error' => 'Not signed in']);
    }

    $file = $_FILES['picture'] ?? null;
    if (is_array($file) && in_array($file['error'] ?? null, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
        pictureResponse(400, ['success' => false, 'error' => 'Profile picture must be 2 MB or smaller']);
    }
    if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        pictureResponse(400, ['success' => false, 'error' => 'A profile picture file is required']);
    }

    $temporaryPath = $file['tmp_name'] ?? null;
    $size = $file['size'] ?? null;
    if (!is_string($temporaryPath) || !is_uploaded_file($temporaryPath)
        || !is_int($size) || $size < 1 || $size > PROFILE_PICTURE_MAX_BYTES) {
        pictureResponse(400, ['success' => false, 'error' => 'Profile picture must be 2 MB or smaller']);
    }

    $image = @getimagesize($temporaryPath);
    $extensions = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png'];
    $type = is_array($image) ? ($image[2] ?? null) : null;
    if (!is_int($type) || !isset($extensions[$type]) || ($image[0] ?? 0) < 1 || ($image[1] ?? 0) < 1) {
        pictureResponse(400, ['success' => false, 'error' => 'Profile picture must be a JPG or PNG image']);
    }

    $directory = profilePictureDirectory();
    if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
        throw new RuntimeException('Cannot create profile picture directory');
    }

    $oldName = storedProfilePictureName($database, $user['uuid']);

    $name = bin2hex(random_bytes(16)) . '.' . $extensions[$type];
    $newPath = $directory . '/' . $name;
    if (!move_uploaded_file($temporaryPath, $newPath)) {
        throw new RuntimeException('Cannot save profile picture file');
    }
    chmod($newPath, 0644);

    $statement = $database->prepare(
        'INSERT INTO profilePictures (uuid, fileName)
         VALUES (:uuid, :fileName)
         ON DUPLICATE KEY UPDATE fileName = VALUES(fileName), updatedAt = CURRENT_TIMESTAMP'
    );
    $statement->execute([':uuid' => $user['uuid'], ':fileName' => $name]);

    if ($oldName !== null && is_file($directory . '/' . $oldName)) {
        @unlink($directory . '/' . $oldName);
    }

    pictureResponse(200, [
        'success' => true,
        'profilePictureUrl' => rtrim(getSiteBaseUrl(), '/') . '/uploads/profiles/' . $name,
    ]);
} catch (Throwable $exception) {
    if ($newPath !== null && is_file($newPath)) {
        @unlink($newPath);
    }
    error_log('Profile picture error: ' . $exception->getMessage());
    pictureResponse(500, ['success' => false, 'error' => 'Unable to upload profile picture']);
}
