<?php
declare(strict_types=1);

const CHAPTER_AUDIO_MAX_BYTES = 100 * 1024 * 1024;

final class ChapterAudioException extends RuntimeException
{
    public int $httpStatus;

    public function __construct(string $message, int $httpStatus = 400)
    {
        parent::__construct($message);
        $this->httpStatus = $httpStatus;
    }
}

/**
 * Creates the audio table and the stories.audio flag when they are missing.
 * Both statements commit implicitly in MySQL, so call this before beginTransaction().
 * Returns true when stories.audio exists.
 */
function ensureChapterAudioSchema(PDO $database): bool
{
    static $hasStoriesColumn = null;
    if ($hasStoriesColumn !== null) {
        return $hasStoriesColumn;
    }

    $database->exec(
        'CREATE TABLE IF NOT EXISTS audio (
            chapterId INT NOT NULL PRIMARY KEY,
            storyId INT NOT NULL,
            fileName VARCHAR(64) NOT NULL,
            updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            INDEX audioStoryId (storyId)
        )'
    );

    try {
        $statement = $database->query(
            "SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'stories' AND COLUMN_NAME = 'audio'"
        );
        if ((int)$statement->fetchColumn() === 0) {
            $database->exec('ALTER TABLE stories ADD COLUMN audio TINYINT(1) NOT NULL DEFAULT 0');
        }
        $hasStoriesColumn = true;
    } catch (Throwable $error) {
        // Another request may have added the column first; the audio table still works without it.
        error_log('Chapter audio: could not ensure stories.audio: ' . $error->getMessage());
        $hasStoriesColumn = false;
    }

    return $hasStoriesColumn;
}

function isValidChapterAudioName(?string $name): bool
{
    return $name !== null && preg_match('/^[a-f0-9]{32}\.mp3$/', $name) === 1;
}

/** Validate the actual upload, never its browser-supplied MIME type or name. */
function validateChapterAudioUpload(array $file): array
{
    $error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
    if (!is_int($error)) {
        throw new ChapterAudioException('Invalid audio upload.');
    }
    if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
        throw new ChapterAudioException('Audio file is too large. Choose a file that is 100 MB or smaller.', 413);
    }
    if ($error !== UPLOAD_ERR_OK) {
        throw new ChapterAudioException($error === UPLOAD_ERR_NO_FILE ? 'Choose an audio file to upload.' : 'Audio upload failed.');
    }

    $temporaryPath = $file['tmp_name'] ?? null;
    if (!is_string($temporaryPath) || !is_uploaded_file($temporaryPath)) {
        throw new ChapterAudioException('Invalid audio upload.');
    }
    $size = filesize($temporaryPath);
    if ($size === false || $size === 0) {
        throw new ChapterAudioException('The selected audio file is empty or unreadable.');
    }
    if ($size > CHAPTER_AUDIO_MAX_BYTES) {
        throw new ChapterAudioException('Audio file is too large. Choose a file that is 100 MB or smaller.', 413);
    }

    // An .mp3 starts with an ID3 tag or with an MPEG audio frame header (11 set sync bits).
    $handle = @fopen($temporaryPath, 'rb');
    $header = $handle === false ? false : fread($handle, 3);
    if ($handle !== false) {
        fclose($handle);
    }
    if (!is_string($header) || strlen($header) < 3) {
        throw new ChapterAudioException('The selected audio file is empty or unreadable.');
    }
    $isId3 = $header === 'ID3';
    $second = ord($header[1]);
    $isFrame = ord($header[0]) === 0xFF && ($second & 0xE0) === 0xE0
        && ($second & 0x18) !== 0x08 // reserved MPEG version
        && ($second & 0x06) !== 0x00; // reserved layer
    if (!$isId3 && !$isFrame) {
        throw new ChapterAudioException('Unsupported file type. Choose an .mp3 file.', 415);
    }

    return ['path' => $temporaryPath];
}

/** Store a validated upload under uploads/chapter-audio/<storyId>/ with a random name. */
function storeChapterAudio(array $validated, int $storyId): string
{
    $directory = dirname(__DIR__) . '/uploads/chapter-audio/' . $storyId;
    $path = null;
    try {
        if (!is_dir($directory) && !@mkdir($directory, 0775, true) && !is_dir($directory)) {
            throw new RuntimeException('Unable to create the chapter audio directory.');
        }
        $path = $directory . '/' . bin2hex(random_bytes(16)) . '.mp3';
        // Reserve our random filename exclusively before moving the upload.
        $reserved = @fopen($path, 'x');
        if ($reserved === false) {
            $path = null; // Never delete a file this request did not create.
            throw new RuntimeException('Unable to create a chapter audio file.');
        }
        fclose($reserved);
        if (!move_uploaded_file($validated['path'], $path)) {
            throw new RuntimeException('Unable to save the chapter audio.');
        }
        if (!@chmod($path, 0644)) {
            throw new RuntimeException('Unable to set chapter audio permissions.');
        }
        return $path;
    } catch (Throwable $error) {
        if ($path !== null && is_file($path)) @unlink($path);
        throw $error;
    }
}

/** Delete a stored audio file by its saved name; used when audio is replaced. */
function deleteChapterAudioFile(int $storyId, string $fileName): void
{
    if (!isValidChapterAudioName($fileName)) {
        return;
    }
    $path = dirname(__DIR__) . '/uploads/chapter-audio/' . $storyId . '/' . $fileName;
    if (is_file($path)) @unlink($path);
}

/** Include the deployment subdirectory; never depend on an untrusted Host header. */
function chapterAudioPublicUrl(int $storyId, string $fileName): string
{
    $script = $_SERVER['SCRIPT_NAME'] ?? '/backend/UploadChapterAudio.php';
    $base = rtrim(str_replace('\\', '/', dirname(dirname($script))), '/');
    return $base . '/uploads/chapter-audio/' . $storyId . '/' . rawurlencode($fileName);
}

/** Map of chapterId => audioUrl for every chapter in a story that has audio. */
function chapterAudioUrlsForStory(PDO $database, int $storyId): array
{
    try {
        ensureChapterAudioSchema($database);
        $statement = $database->prepare('SELECT chapterId, fileName FROM audio WHERE storyId = :storyId');
        $statement->execute([':storyId' => $storyId]);
        $urls = [];
        foreach ($statement->fetchAll() as $row) {
            if (isValidChapterAudioName($row['fileName'])) {
                $urls[(int)$row['chapterId']] = chapterAudioPublicUrl($storyId, $row['fileName']);
            }
        }
        return $urls;
    } catch (Throwable $error) {
        // Audio is optional; never stop chapters from loading because of it.
        error_log('Chapter audio lookup error: ' . $error->getMessage());
        return [];
    }
}

/** The audioUrl for one chapter, or null when it has no audio. */
function chapterAudioUrlForChapter(PDO $database, int $chapterId, int $storyId): ?string
{
    return chapterAudioUrlsForStory($database, $storyId)[$chapterId] ?? null;
}