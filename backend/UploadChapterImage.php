<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ChapterImageStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

// Uses the same session and CSRF contracts as CreateChapter/UpdateChapter.
requireCsrfToken();

$storedPath = null;
try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        throw new ChapterImageException('Authentication required', 401);
    }

    // PHP discards both fields and files when the entire multipart body exceeds post_max_size.
    if (empty($_POST) && empty($_FILES) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > CHAPTER_IMAGE_MAX_BYTES) {
        throw new ChapterImageException('Upload exceeds the server request limit. Choose an image that is 5 MB or smaller.', 413);
    }
    $storyId = filter_var($_POST['storyId'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $chapterId = array_key_exists('chapterId', $_POST)
        ? filter_var($_POST['chapterId'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : null;
    if (!$storyId || $chapterId === false) {
        throw new ChapterImageException('A valid storyId and, when supplied, chapterId are required.');
    }

    $database->beginTransaction();
    // Lock the parent just as the chapter-writing endpoints do.
    $statement = $database->prepare('SELECT storyId, createdBy FROM stories WHERE storyId = :storyId FOR UPDATE');
    $statement->execute([':storyId' => $storyId]);
    $story = $statement->fetch();
    if (!$story) throw new ChapterImageException('Story not found', 404);

    if ($story['createdBy'] !== $user['uuid']) {
        $statement = $database->prepare(
            'SELECT userUuid FROM storyCollaborators WHERE storyId = :storyId AND userUuid = :userUuid FOR UPDATE'
        );
        $statement->execute([':storyId' => $storyId, ':userUuid' => $user['uuid']]);
        if ($statement->fetch() === false) {
            throw new ChapterImageException('You are not authorized to upload images for this story', 403);
        }
    }

    // Omitted chapterId is intentional for the editor's new, unsaved chapters.
    if ($chapterId !== null) {
        $statement = $database->prepare('SELECT chapterId FROM chapters WHERE chapterId = :chapterId AND storyId = :storyId LIMIT 1');
        $statement->execute([':chapterId' => $chapterId, ':storyId' => $storyId]);
        if ($statement->fetch() === false) throw new ChapterImageException('Chapter not found in this story', 404);
    }

    $file = $_FILES['image'] ?? null;
    if (!is_array($file)) throw new ChapterImageException('Choose an image to upload.');
    $validated = validateChapterImageUpload($file);
    $storedPath = storeChapterImage($validated, $storyId);
    $imageUrl = chapterImagePublicUrl($storedPath, $storyId);
    $database->commit();

    echo json_encode(['success' => true, 'imageUrl' => $imageUrl], JSON_UNESCAPED_SLASHES);
} catch (Throwable $error) {
    if (isset($database) && $database->inTransaction()) $database->rollBack();
    if ($storedPath !== null && is_file($storedPath)) @unlink($storedPath);
    if ($error instanceof ChapterImageException) {
        http_response_code($error->httpStatus);
        echo json_encode(['success' => false, 'error' => $error->getMessage()]);
    } else {
        error_log('Chapter image upload error: ' . $error->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Image upload failed.']);
    }
}
