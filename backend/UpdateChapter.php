<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/htmlSanitize.php';

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed',
    ]);
    exit;
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();

    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid JSON request body',
        ]);
        exit;
    }

    $chapterId = filter_var(
        $input['chapterId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    if (
        $chapterId === false ||
        $chapterId === null ||
        !array_key_exists('chapterTitle', $input) ||
        !array_key_exists('chapterBody', $input) ||
        !is_string($input['chapterBody']) ||
        ($input['chapterTitle'] !== null && !is_string($input['chapterTitle']))
    ) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid or incomplete chapter data',
        ]);
        exit;
    }

    // chapterStatus is optional for normal autosaves.
    // Only "published" is a request to replace the public version.
    $requestedStatus = $input['chapterStatus'] ?? null;

    if (
        $requestedStatus !== null &&
        (!is_string($requestedStatus) ||
            !in_array($requestedStatus, ['draft', 'published'], true))
    ) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid chapter status',
        ]);
        exit;
    }

    $publishRequested = $requestedStatus === 'published';
    $chapterTitle = trim((string)$input['chapterTitle']);
    $chapterTitleValue = $chapterTitle !== '' ? $chapterTitle : null;
    $chapterBody = sanitizeStoryHtml($input['chapterBody']);

    if ($publishRequested) {
        $plainText = trim(
            html_entity_decode(
                strip_tags($chapterBody),
                ENT_QUOTES | ENT_HTML5,
                'UTF-8'
            )
        );

        // Sanitization has already removed invalid image sources and unsafe HTML.
        // The frontend permits image-only chapters, so publication must too.
        $hasImage = preg_match('/<img\b/i', $chapterBody) === 1;
        if ($chapterTitle === '' || ($plainText === '' && !$hasImage)) {
            http_response_code(400);
            echo json_encode([
                'success' => false,
                'error' => 'Published chapters require a title and body',
            ]);
            exit;
        }
    }

    // Both a draft and published row can have the same chapterId,
    // but they always belong to the same parent story.
    $statement = $database->prepare(
        'SELECT c.storyId,
                c.chapterNum,
                s.createdBy,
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

    $chapterOwner = $statement->fetch();

    if ($chapterOwner === false) {
        http_response_code(404);
        echo json_encode([
            'success' => false,
            'error' => 'Chapter not found',
        ]);
        exit;
    }

    $isCreator = $chapterOwner['createdBy'] === $user['uuid'];
    $isCollaborator = (int)$chapterOwner['isCollaborator'] === 1;

    if (!$isCreator && !$isCollaborator) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'You are not authorized to update this chapter',
        ]);
        exit;
    }

    // Collaborators may update the shared draft, but publication remains an
    // owner-only action enforced by the backend.
    if ($publishRequested && !$isCreator) {
        http_response_code(403);
        echo json_encode([
            'success' => false,
            'error' => 'Only the story creator may publish chapters',
        ]);
        exit;
    }

    $database->beginTransaction();

    try {
        // Serialize edits for this story. With the lock held, each request
        // observes the result of the previously committed request, and the
        // last request to commit becomes the authoritative draft state.
        $statement = $database->prepare(
            'SELECT storyId
             FROM stories
             WHERE storyId = :storyId
             FOR UPDATE'
        );

        $statement->execute([
            ':storyId' => $chapterOwner['storyId'],
        ]);

        $accessStatement = $database->prepare(
            'SELECT createdBy, EXISTS(SELECT 1 FROM storyCollaborators sc
             WHERE sc.storyId = stories.storyId AND sc.userUuid = :userUuid) AS isCollaborator
             FROM stories WHERE storyId = :storyId'
        );
        $accessStatement->execute([':storyId'=>$chapterOwner['storyId'], ':userUuid'=>$user['uuid']]);
        $currentAccess = $accessStatement->fetch();
        if (!$currentAccess || ($currentAccess['createdBy'] !== $user['uuid'] && !(int)$currentAccess['isCollaborator'])) {
            $database->rollBack();
            http_response_code(403);
            echo json_encode(['success'=>false, 'error'=>'You are not authorized to update this chapter']);
            exit;
        }

        $statement = $database->prepare(
            "SELECT chapterId, storyId, chapterNum, chapterTitle, chapterBody
             FROM chapters
             WHERE chapterId = :chapterId
               AND status = 'draft'
             LIMIT 1"
        );

        $statement->execute([
            ':chapterId' => $chapterId,
        ]);

        $draft = $statement->fetch();

        if ($publishRequested) {
            if ($draft !== false) {
                // The new published version replaces the old one.
                $statement = $database->prepare(
                    "DELETE FROM chapters
                     WHERE chapterId = :chapterId
                       AND status = 'published'"
                );

                $statement->execute([
                    ':chapterId' => $chapterId,
                ]);

                $statement = $database->prepare(
                    "UPDATE chapters
                     SET chapterTitle = :chapterTitle,
                         chapterBody = :chapterBody,
                         status = 'published'
                     WHERE chapterId = :chapterId
                       AND status = 'draft'"
                );

                $statement->execute([
                    ':chapterTitle' => $chapterTitleValue,
                    ':chapterBody' => $chapterBody,
                    ':chapterId' => $chapterId,
                ]);

                $result = [
                    'chapterId' => (int)$draft['chapterId'],
                    'storyId' => (int)$draft['storyId'],
                    'chapterNum' => (int)$draft['chapterNum'],
                    'chapterTitle' => $chapterTitleValue,
                    'chapterBody' => $chapterBody,
                    'status' => 'published',
                ];
            } else {
                // No private revision exists. Publishing updates the existing
                // published row directly because the author explicitly asked
                // to make this content public.
                $statement = $database->prepare(
                    "SELECT chapterId, storyId, chapterNum
                     FROM chapters
                     WHERE chapterId = :chapterId
                       AND status = 'published'
                     LIMIT 1"
                );

                $statement->execute([
                    ':chapterId' => $chapterId,
                ]);

                $published = $statement->fetch();

                if ($published === false) {
                    throw new RuntimeException('Published chapter not found');
                }

                $statement = $database->prepare(
                    "UPDATE chapters
                     SET chapterTitle = :chapterTitle,
                         chapterBody = :chapterBody
                     WHERE chapterId = :chapterId
                       AND status = 'published'"
                );

                $statement->execute([
                    ':chapterTitle' => $chapterTitleValue,
                    ':chapterBody' => $chapterBody,
                    ':chapterId' => $chapterId,
                ]);

                $result = [
                    'chapterId' => (int)$published['chapterId'],
                    'storyId' => (int)$published['storyId'],
                    'chapterNum' => (int)$published['chapterNum'],
                    'chapterTitle' => $chapterTitleValue,
                    'chapterBody' => $chapterBody,
                    'status' => 'published',
                ];
            }
        } elseif ($draft !== false) {
            // Autosave / Save Draft: update the existing private revision.
            $statement = $database->prepare(
                "UPDATE chapters
                 SET chapterTitle = :chapterTitle,
                     chapterBody = :chapterBody
                 WHERE chapterId = :chapterId
                   AND status = 'draft'"
            );

            $statement->execute([
                ':chapterTitle' => $chapterTitleValue,
                ':chapterBody' => $chapterBody,
                ':chapterId' => $chapterId,
            ]);

            $result = [
                'chapterId' => (int)$draft['chapterId'],
                'storyId' => (int)$draft['storyId'],
                'chapterNum' => (int)$draft['chapterNum'],
                'chapterTitle' => $chapterTitleValue,
                'chapterBody' => $chapterBody,
                'status' => 'draft',
            ];
        } else {
            // The author is editing a published chapter for the first time.
            // Leave its public row untouched and create the private draft row.
            $statement = $database->prepare(
                "SELECT chapterId, storyId, chapterNum, chapterTitle, chapterBody
                 FROM chapters
                 WHERE chapterId = :chapterId
                   AND status = 'published'
                 LIMIT 1"
            );

            $statement->execute([
                ':chapterId' => $chapterId,
            ]);

            $published = $statement->fetch();

            if ($published === false) {
                throw new RuntimeException('Published chapter not found');
            }

            // Avoid making a meaningless draft copy during an autosave that
            // contains exactly the already-published data.
            if (
                ($published['chapterTitle'] ?? null) === $chapterTitleValue &&
                $published['chapterBody'] === $chapterBody
            ) {
                $result = [
                    'chapterId' => (int)$published['chapterId'],
                    'storyId' => (int)$published['storyId'],
                    'chapterNum' => (int)$published['chapterNum'],
                    'chapterTitle' => $published['chapterTitle'],
                    'chapterBody' => $published['chapterBody'],
                    'status' => 'published',
                ];
            } else {
                $statement = $database->prepare(
                    "INSERT INTO chapters
                        (chapterId, storyId, chapterNum, chapterTitle, chapterBody, status)
                     VALUES
                        (:chapterId, :storyId, :chapterNum, :chapterTitle, :chapterBody, 'draft')"
                );

                $statement->execute([
                    ':chapterId' => $chapterId,
                    ':storyId' => $published['storyId'],
                    ':chapterNum' => $published['chapterNum'],
                    ':chapterTitle' => $chapterTitleValue,
                    ':chapterBody' => $chapterBody,
                ]);

                $result = [
                    'chapterId' => (int)$published['chapterId'],
                    'storyId' => (int)$published['storyId'],
                    'chapterNum' => (int)$published['chapterNum'],
                    'chapterTitle' => $chapterTitleValue,
                    'chapterBody' => $chapterBody,
                    'status' => 'draft',
                ];
            }
        }

        $database->commit();

        echo json_encode([
            'success' => true,
            'chapter' => $result,
        ]);
    } catch (Throwable $exception) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }

        throw $exception;
    }
} catch (Throwable $exception) {
    error_log('Update chapter error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to update chapter',
    ]);
}

