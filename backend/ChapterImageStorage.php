<?php
declare(strict_types=1);

const CHAPTER_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const CHAPTER_IMAGE_MAX_PIXELS = 20000000;

final class ChapterImageException extends RuntimeException
{
    public int $httpStatus;

    public function __construct(string $message, int $httpStatus = 400)
    {
        parent::__construct($message);
        $this->httpStatus = $httpStatus;
    }
}

/** Validate the actual upload, never its browser-supplied MIME type or name. */
function validateChapterImageUpload(array $file): array
{
    $error = $file['error'] ?? UPLOAD_ERR_NO_FILE;
    if (!is_int($error)) {
        throw new ChapterImageException('Invalid image upload.');
    }
    if ($error === UPLOAD_ERR_INI_SIZE || $error === UPLOAD_ERR_FORM_SIZE) {
        throw new ChapterImageException('Image is too large. Choose a file that is 5 MB or smaller.', 413);
    }
    if ($error !== UPLOAD_ERR_OK) {
        throw new ChapterImageException($error === UPLOAD_ERR_NO_FILE ? 'Choose an image to upload.' : 'Image upload failed.');
    }

    $temporaryPath = $file['tmp_name'] ?? null;
    if (!is_string($temporaryPath) || !is_uploaded_file($temporaryPath)) {
        throw new ChapterImageException('Invalid image upload.');
    }
    $size = filesize($temporaryPath);
    if ($size === false || $size === 0) {
        throw new ChapterImageException('The selected image is empty or unreadable.');
    }
    if ($size > CHAPTER_IMAGE_MAX_BYTES) {
        throw new ChapterImageException('Image is too large. Choose a file that is 5 MB or smaller.', 413);
    }

    // Match the existing cover/profile uploaders: inspect image headers with
    // PHP's built-in getimagesize(), without requiring GD or fileinfo.
    $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
    $info = @getimagesize($temporaryPath);
    $type = is_array($info) ? ($info[2] ?? null) : null;
    if (!is_int($type) || !isset($types[$type])) {
        throw new ChapterImageException('Unsupported file type. Choose a valid JPG, PNG, or WebP image.', 415);
    }
    [$width, $height] = $info;
    if ($width < 1 || $height < 1 || $width > 10000 || $height > 10000 || $width * $height > CHAPTER_IMAGE_MAX_PIXELS) {
        throw new ChapterImageException('Image dimensions are too large. Choose an image up to 20 megapixels and 10,000 pixels per side.', 413);
    }

    return ['path' => $temporaryPath, 'extension' => $types[$type]];
}

/** Store a validated upload using the same built-in PHP flow as story covers. */
function storeChapterImage(array $validated, int $storyId): string
{
    $extension = $validated['extension'];
    if (!in_array($extension, ['jpg', 'png', 'webp'], true)) {
        throw new ChapterImageException('Unsupported file type.', 415);
    }
    $directory = dirname(__DIR__) . '/uploads/chapter-images/' . $storyId;
    $path = null;
    try {
        if (!is_dir($directory) && !@mkdir($directory, 0775, true) && !is_dir($directory)) {
            throw new RuntimeException('Unable to create the chapter image directory.');
        }
        $path = $directory . '/' . bin2hex(random_bytes(16)) . '.' . $extension;
        // Reserve our random filename exclusively before moving the upload.
        $reserved = @fopen($path, 'x');
        if ($reserved === false) {
            $path = null; // Never delete a file this request did not create.
            throw new RuntimeException('Unable to create a chapter image file.');
        }
        fclose($reserved);
        if (!move_uploaded_file($validated['path'], $path)) {
            throw new RuntimeException('Unable to save the chapter image.');
        }
        if (!@chmod($path, 0644)) {
            throw new RuntimeException('Unable to set chapter image permissions.');
        }
        return $path;
    } catch (Throwable $error) {
        if ($path !== null && is_file($path)) @unlink($path);
        throw $error;
    }
}

/** Include the deployment subdirectory; never depend on an untrusted Host header. */
function chapterImagePublicUrl(string $path, int $storyId): string
{
    $script = $_SERVER['SCRIPT_NAME'] ?? '/backend/UploadChapterImage.php';
    $base = rtrim(str_replace('\\', '/', dirname(dirname($script))), '/');
    return $base . '/uploads/chapter-images/' . $storyId . '/' . rawurlencode(basename($path));
}
