<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

const MAX_COVER_BYTES = 5 * 1024 * 1024;

function coverResponse(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

function phpSizeInBytes(string $value): int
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

function storedCoverPath(?string $url): ?string
{
    if ($url === null) {
        return null;
    }

    $prefix = rtrim(getSiteBaseUrl(), '/') . '/uploads/covers/';
    if (!str_starts_with($url, $prefix)) {
        return null;
    }

    $name = substr($url, strlen($prefix));
    if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $name)) {
        return null;
    }

    return dirname(__DIR__) . '/uploads/covers/' . $name;
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method !== 'POST' && $method !== 'DELETE') {
    header('Allow: POST, DELETE');
    coverResponse(405, ['success' => false, 'error' => 'Method not allowed']);
}

requireCsrfToken();

// PHP empties both form fields and files when the entire request exceeds post_max_size.
if ($method === 'POST' && empty($_POST) && empty($_FILES)
    && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > phpSizeInBytes((string) ini_get('post_max_size'))) {
    coverResponse(400, ['success' => false, 'error' => 'Cover must be 5 MB or smaller']);
}

$storyId = filter_var(
    $method === 'POST' ? ($_POST['storyId'] ?? null) : ($_GET['storyId'] ?? null),
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);
if ($storyId === false || $storyId === null) {
    coverResponse(400, ['success' => false, 'error' => 'Valid storyId is required']);
}

$newPath = null;
try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        coverResponse(401, ['success' => false, 'error' => 'Authentication required']);
    }

    $statement = $database->prepare('SELECT createdBy, coverUrl FROM stories WHERE storyId = :storyId');
    $statement->execute([':storyId' => $storyId]);
    $story = $statement->fetch();
    if ($story === false) {
        coverResponse(404, ['success' => false, 'error' => 'Story not found']);
    }
    if ($story['createdBy'] !== $user['uuid']) {
        coverResponse(403, ['success' => false, 'error' => 'You cannot change this story']);
    }

    $oldPath = storedCoverPath($story['coverUrl']);
    $coverUrl = null;

    if ($method === 'POST') {
        $file = $_FILES['cover'] ?? null;
        if (is_array($file) && in_array($file['error'] ?? null, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
            coverResponse(400, ['success' => false, 'error' => 'Cover must be 5 MB or smaller']);
        }
        if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            coverResponse(400, ['success' => false, 'error' => 'Valid cover file is required']);
        }

        $temporaryPath = $file['tmp_name'] ?? null;
        $size = $file['size'] ?? null;
        if (!is_string($temporaryPath) || !is_uploaded_file($temporaryPath)
            || !is_int($size) || $size < 1 || $size > MAX_COVER_BYTES) {
            coverResponse(400, ['success' => false, 'error' => 'Cover must be 5 MB or smaller']);
        }

        $image = @getimagesize($temporaryPath);
        $extensions = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
        $type = is_array($image) ? ($image[2] ?? null) : null;
        if (!is_int($type) || !isset($extensions[$type]) || ($image[0] ?? 0) < 1 || ($image[1] ?? 0) < 1) {
            coverResponse(400, ['success' => false, 'error' => 'Cover must be a JPG, PNG, or WebP image']);
        }

        $directory = dirname(__DIR__) . '/uploads/covers';
        if (!is_dir($directory) && !mkdir($directory, 0755, true) && !is_dir($directory)) {
            throw new RuntimeException('Cannot create cover directory');
        }

        $name = bin2hex(random_bytes(16)) . '.' . $extensions[$type];
        $newPath = $directory . '/' . $name;
        if (!move_uploaded_file($temporaryPath, $newPath)) {
            throw new RuntimeException('Cannot save cover file');
        }
        chmod($newPath, 0644);
        $coverUrl = rtrim(getSiteBaseUrl(), '/') . '/uploads/covers/' . $name;
    }

    $update = $database->prepare('UPDATE stories SET coverUrl = :coverUrl WHERE storyId = :storyId');
    $update->bindValue(':coverUrl', $coverUrl);
    $update->bindValue(':storyId', $storyId, PDO::PARAM_INT);
    $update->execute();

    if ($oldPath !== null && is_file($oldPath)) {
        @unlink($oldPath);
    }

    coverResponse(200, ['success' => true, 'coverUrl' => $coverUrl]);
} catch (Throwable $exception) {
    if ($newPath !== null && is_file($newPath)) {
        @unlink($newPath);
    }
    error_log('Story cover error: ' . $exception->getMessage());
    coverResponse(500, ['success' => false, 'error' => 'Unable to update story cover']);
}
