<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ChapterAudioStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

// Uses the same session and CSRF contracts as UploadChapterImage.
requireCsrfToken();

$storedPath = null;
try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        throw new ChapterAudioException('Authentication required', 401);
    }

    // PHP discards both fields and files when the whole multipart body exceeds post_max_size.
    if (empty($_POST) && empty($_FILES) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        throw new ChapterAudioException('Upload exceeds the server request limit. Choose an audio file that is 100 MB or smaller.', 413);
    }
    $chapterId = filter_var($_POST['chapterId'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $suppliedStoryId = array_key_exists('storyId', $_POST)
        ? filter_var($_POST['storyId'], FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]) : null;
    if (!$chapterId || $suppliedStoryId === false) {
        throw new ChapterAudioException('A valid chapterId and, when supplied, storyId are required.');
    }

    // Creates the table and column; these commit implicitly, so they run before the transaction.
    $hasStoriesColumn = ensureChapterAudioSchema($database);

    $database->beginTransaction();

    // The story always comes from the chapter, never from the client alone.
    $statement = $database->prepare('SELECT storyId FROM chapters WHERE chapterId = :chapterId LIMIT 1');
    $statement->execute([':chapterId' => $chapterId]);
    $chapter = $statement->fetch();
    if (!$chapter) throw new ChapterAudioException('Chapter not found', 404);
    $storyId = (int)$chapter['storyId'];
    if ($suppliedStoryId !== null && $suppliedStoryId !== $storyId) {
        throw new ChapterAudioException('Chapter not found in this story', 404);
    }

    // Lock the parent story like the other chapter-writing endpoints do.
    $statement = $database->prepare('SELECT storyId, createdBy FROM stories WHERE storyId = :storyId FOR UPDATE');
    $statement->execute([':storyId' => $storyId]);
    $story = $statement->fetch();
    if (!$story) throw new ChapterAudioException('Story not found', 404);
    if ($story['createdBy'] !== $user['uuid']) {
        throw new ChapterAudioException('Only the story owner can upload audio for this story', 403);
    }

    $file = $_FILES['audio'] ?? null;
    if (!is_array($file)) throw new ChapterAudioException('Choose an audio file to upload.');
    $validated = validateChapterAudioUpload($file);
    $storedPath = storeChapterAudio($validated, $storyId);
    $fileName = basename($storedPath);

    $statement = $database->prepare('SELECT fileName FROM audio WHERE chapterId = :chapterId FOR UPDATE');
    $statement->execute([':chapterId' => $chapterId]);
    $previousName = $statement->fetchColumn();

    if ($previousName === false) {
        $statement = $database->prepare(
            'INSERT INTO audio (chapterId, storyId, fileName) VALUES (:chapterId, :storyId, :fileName)'
        );
    } else {
        $statement = $database->prepare(
            'UPDATE audio SET storyId = :storyId, fileName = :fileName, updatedAt = CURRENT_TIMESTAMP
             WHERE chapterId = :chapterId'
        );
    }
    $statement->execute([':chapterId' => $chapterId, ':storyId' => $storyId, ':fileName' => $fileName]);

    if ($hasStoriesColumn) {
        $statement = $database->prepare('UPDATE stories SET audio = 1 WHERE storyId = :storyId');
        $statement->execute([':storyId' => $storyId]);
    }

    $database->commit();
    $storedPath = null; // The upload is saved; never delete it after this point.

    // The replaced file is no longer referenced anywhere.
    if (is_string($previousName)) deleteChapterAudioFile($storyId, $previousName);

    echo json_encode(
        ['success' => true, 'audioUrl' => chapterAudioPublicUrl($storyId, $fileName)],
        JSON_UNESCAPED_SLASHES
    );
} catch (Throwable $error) {
    if (isset($database) && $database->inTransaction()) $database->rollBack();
    if ($storedPath !== null && is_file($storedPath)) @unlink($storedPath);
    if ($error instanceof ChapterAudioException) {
        http_response_code($error->httpStatus);
        echo json_encode(['success' => false, 'error' => $error->getMessage()]);
    } else {
        error_log('Chapter audio upload error: ' . $error->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Audio upload failed.']);
    }
}