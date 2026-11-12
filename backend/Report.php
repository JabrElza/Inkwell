<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ReportStorage.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function reportResponse(int $status, bool $success, ?string $error = null): never
{
    http_response_code($status);
    $result = ['success' => $success];
    if ($error !== null) {
        $result['error'] = $error;
    }
    echo json_encode($result);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    reportResponse(405, false, 'Method not allowed');
}

requireCsrfToken();

$storyId = filter_var(
    $_POST['story_id'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);

if ($storyId === false || $storyId === null) {
    reportResponse(400, false, 'Valid story_id is required');
}

$rawContent = $_POST['content'] ?? '';
if (!is_string($rawContent)) {
    reportResponse(400, false, 'Report content must be text');
}

$content = trim($rawContent);

if ($content === '') {
    reportResponse(400, false, 'Please specify a reason for your report.');
}

if (mb_strlen($content, 'UTF-8') > REPORT_MAX_LENGTH) {
    reportResponse(400, false, 'Your report is too big (limit ' . REPORT_MAX_LENGTH . ' characters).');
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());
    if ($user === null) {
        reportResponse(401, false, 'Authentication required');
    }

    $statement = $database->prepare("SELECT storyId FROM stories WHERE storyId = :storyId AND status = 'published'");
    $statement->execute([':storyId' => $storyId]);
    if ($statement->fetch() === false) {
        reportResponse(404, false, 'Story not found');
    }

    ensureReportsTable($database);
    // Each user has one report per story, so reporting again replaces the earlier text.
    $statement = $database->prepare(
        'INSERT INTO reports (userUuid, storyId, content) VALUES (:userUuid, :storyId, :content)
         ON DUPLICATE KEY UPDATE content = VALUES(content), createdAt = CURRENT_TIMESTAMP'
    );
    $statement->execute([
        ':userUuid' => $user['uuid'],
        ':storyId' => $storyId,
        ':content' => $content,
    ]);

    http_response_code(201);
    echo json_encode(['success' => true, 'storyId' => $storyId]);
} catch (Throwable $exception) {
    error_log('Report story error: ' . $exception->getMessage());
    reportResponse(500, false, 'Unable to send report');
}
