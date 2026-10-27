<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

function sendJsonError(int $status, string $message): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode([
        'success' => false,
        'error' => $message,
    ]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    sendJsonError(405, 'Method not allowed');
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        sendJsonError(401, 'Authentication required');
    }

    $chapterId = filter_var(
        $_GET['chapterId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    if ($chapterId === false || $chapterId === null) {
        sendJsonError(400, 'Valid chapter ID is required');
    }

    if (session_status() === PHP_SESSION_ACTIVE) session_write_close();

    // Both draft and published rows can share a chapterId. They always share
    // the same story, so either row is sufficient for the access check.
    $statement = $database->prepare(
        'SELECT s.createdBy,
                EXISTS (
                    SELECT 1
                    FROM storyCollaborators sc
                    WHERE sc.storyId = c.storyId
                      AND sc.userUuid = :userUuid
                ) AS isCollaborator
         FROM chapters c
         INNER JOIN stories s ON s.storyId = c.storyId
         WHERE c.chapterId = :chapterId
         LIMIT 1'
    );

    $statement->execute([
        ':chapterId' => $chapterId,
        ':userUuid' => $user['uuid'],
    ]);

    $access = $statement->fetch();

    if ($access === false) {
        sendJsonError(404, 'Chapter not found');
    }

    $isCreator = $access['createdBy'] === $user['uuid'];
    $isCollaborator = (int)$access['isCollaborator'] === 1;

    if (!$isCreator && !$isCollaborator) {
        sendJsonError(403, 'You are not authorized to view this chapter');
    }

    // The draft is the authoritative editor state when it exists. Otherwise,
    // send the published row so clients can begin a new private revision from
    // the currently published content.
    $chapterStatement = $database->prepare(
        "SELECT chapterId,
                storyId,
                chapterNum,
                chapterTitle,
                chapterBody,
                status
         FROM chapters
         WHERE chapterId = :chapterId
         ORDER BY CASE WHEN status = 'draft' THEN 0 ELSE 1 END
         LIMIT 1"
    );

    ini_set('zlib.output_compression', '0');
    set_time_limit(30);
    ignore_user_abort(false);

    header('Content-Type: text/event-stream; charset=utf-8');
    header('Cache-Control: no-cache, no-transform');
    header('Connection: keep-alive');
    header('X-Accel-Buffering: no');

    // EventSource will reconnect after this request's bounded lifetime.
    echo "retry: 1000\n\n";

    while (ob_get_level() > 0) {
        ob_end_flush();
    }
    flush();

    $lastFingerprint = null;
    $startedAt = time();
    $lastHeartbeatAt = $startedAt;

    // A bounded stream avoids permanently occupying a PHP worker. The
    // browser's EventSource reconnects automatically and immediately receives
    // the current authoritative state again.
    while (!connection_aborted() && time() - $startedAt < 25) {
        // Revocation applies to existing streams, not just reconnects.
        $statement->execute([':chapterId' => $chapterId, ':userUuid' => $user['uuid']]);
        $latestAccess = $statement->fetch();
        if (!$latestAccess || ($latestAccess['createdBy'] !== $user['uuid'] && !(int)$latestAccess['isCollaborator'])) {
            echo "event: access-revoked\n";
            echo 'data: {"error":"Collaboration access removed"}' . "\n\n";
            flush();
            break;
        }
        $chapterStatement->execute([
            ':chapterId' => $chapterId,
        ]);

        $chapter = $chapterStatement->fetch();

        if ($chapter === false) {
            echo "event: chapter-deleted\n";
            echo 'data: ' . json_encode([
                'chapterId' => $chapterId,
            ]) . "\n\n";
            flush();
            break;
        }

        $payload = [
            'chapterId' => (int)$chapter['chapterId'],
            'storyId' => (int)$chapter['storyId'],
            'chapterNum' => (int)$chapter['chapterNum'],
            'chapterTitle' => $chapter['chapterTitle'],
            'chapterBody' => $chapter['chapterBody'],
            'status' => $chapter['status'],
        ];

        $encodedPayload = json_encode(
            $payload,
            JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE
        );

        if ($encodedPayload === false) {
            throw new RuntimeException('Unable to encode chapter event');
        }

        $fingerprint = hash('sha256', $encodedPayload);

        if ($fingerprint !== $lastFingerprint) {
            echo "event: chapter-update\n";
            echo 'data: ' . $encodedPayload . "\n\n";
            flush();
            $lastFingerprint = $fingerprint;
        }

        if (time() - $lastHeartbeatAt >= 10) {
            echo ": keep-alive\n\n";
            flush();
            $lastHeartbeatAt = time();
        }

        usleep(500000);
    }
} catch (Throwable $exception) {
    error_log('Collaborative events error: ' . $exception->getMessage());

    if (!headers_sent()) {
        sendJsonError(500, 'Unable to stream chapter updates');
    }

    echo "event: error\n";
    echo 'data: ' . json_encode([
        'error' => 'Unable to stream chapter updates',
    ]) . "\n\n";
    flush();
}

