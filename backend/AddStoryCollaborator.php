<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');

function sendJsonResponse(int $status, array $body): void
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    sendJsonResponse(405, [
        'success' => false,
        'error' => 'Method not allowed',
    ]);
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        sendJsonResponse(401, [
            'success' => false,
            'error' => 'Authentication required',
        ]);
    }

    $input = json_decode(file_get_contents('php://input'), true);
    $storyId = is_array($input)
        ? filter_var(
            $input['storyId'] ?? null,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]
        )
        : false;
    $userUuid = is_array($input) && is_string($input['userUuid'] ?? null)
        ? strtolower(trim($input['userUuid']))
        : '';

    if (
        $storyId === false ||
        $storyId === null ||
        preg_match(
            '/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/',
            $userUuid
        ) !== 1
    ) {
        sendJsonResponse(400, [
            'success' => false,
            'error' => 'Invalid or incomplete collaboration data',
        ]);
    }

    $database->beginTransaction();

    try {
        // Lock the story while checking ownership and adding the relationship.
        // This keeps collaborator-management requests for one story ordered.
        $statement = $database->prepare(
            'SELECT createdBy
             FROM stories
             WHERE storyId = :storyId
             FOR UPDATE'
        );
        $statement->execute([':storyId' => $storyId]);
        $story = $statement->fetch();

        if ($story === false) {
            $database->rollBack();
            sendJsonResponse(404, [
                'success' => false,
                'error' => 'Story not found',
            ]);
        }

        if ($story['createdBy'] !== $user['uuid']) {
            $database->rollBack();
            sendJsonResponse(403, [
                'success' => false,
                'error' => 'Only the story creator may manage collaborators',
            ]);
        }

        $statement = $database->prepare(
            'SELECT uuid
             FROM users
             WHERE uuid = :userUuid
             LIMIT 1'
        );
        $statement->execute([':userUuid' => $userUuid]);

        if ($statement->fetch() === false) {
            $database->rollBack();
            sendJsonResponse(404, [
                'success' => false,
                'error' => 'User not found',
            ]);
        }

        if ($story['createdBy'] === $userUuid) {
            $database->rollBack();
            sendJsonResponse(409, [
                'success' => false,
                'error' => 'Story creator already has access',
            ]);
        }

        $statement = $database->prepare(
            'SELECT 1
             FROM storyCollaborators
             WHERE storyId = :storyId
               AND userUuid = :userUuid
             LIMIT 1'
        );
        $statement->execute([
            ':storyId' => $storyId,
            ':userUuid' => $userUuid,
        ]);

        if ($statement->fetch() !== false) {
            $database->rollBack();
            sendJsonResponse(409, [
                'success' => false,
                'error' => 'User already has collaboration access',
            ]);
        }

        $statement = $database->prepare(
            'INSERT INTO storyCollaborators (storyId, userUuid)
             VALUES (:storyId, :userUuid)'
        );
        $statement->execute([
            ':storyId' => $storyId,
            ':userUuid' => $userUuid,
        ]);

        $database->commit();

        sendJsonResponse(201, [
            'success' => true,
            'collaboration' => [
                'storyId' => (int)$storyId,
                'userUuid' => $userUuid,
            ],
        ]);
    } catch (Throwable $exception) {
        if ($database->inTransaction()) {
            $database->rollBack();
        }

        throw $exception;
    }
} catch (Throwable $exception) {
    error_log('Add story collaborator error: ' . $exception->getMessage());

    sendJsonResponse(500, [
        'success' => false,
        'error' => 'Unable to add collaboration access',
    ]);
}

