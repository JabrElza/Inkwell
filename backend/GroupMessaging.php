<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

final class GroupMessagingError extends RuntimeException
{
    public int $status;

    public function __construct(int $status, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function groupMessagingReject(int $status, string $message): void
{
    throw new GroupMessagingError($status, $message);
}

/** Centralizes authentication, method checks, JSON errors, and transaction cleanup. */
function groupMessagingRun(string $method, string $failureMessage, callable $handler): void
{
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    $database = null;

    try {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
            header('Allow: ' . $method);
            groupMessagingReject(405, 'Method not allowed');
        }

        $database = getDatabaseConnection();
        $database->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $database->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $user = findSessionUser($database, getSessionToken());
        if ($user === null) {
            groupMessagingReject(401, 'Authentication required');
        }
        if ($method === 'POST') {
            requireCsrfToken();
        }

        $result = $handler($database, $user);
        // Encode before committing: an encoding failure must not commit a mutation.
        $json = json_encode(['success' => true] + $result, JSON_THROW_ON_ERROR);
        if ($database->inTransaction()) {
            $database->commit();
        }
        http_response_code($method === 'POST' ? 201 : 200);
        echo $json;
    } catch (Throwable $exception) {
        if ($database instanceof PDO && $database->inTransaction()) {
            $database->rollBack();
        }
        $status = 500;
        $message = $failureMessage;
        if ($exception instanceof GroupMessagingError) {
            $status = $exception->status;
            $message = $exception->getMessage();
        } else {
            error_log('Group messaging error: ' . $exception->getMessage());
        }
        http_response_code($status);
        echo json_encode(['success' => false, 'error' => $message]);
    }
}

function groupMessagingInput(): array
{
    try {
        $input = json_decode(file_get_contents('php://input'), false, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $exception) {
        groupMessagingReject(400, 'Invalid JSON request body');
    }
    if (!$input instanceof stdClass) {
        groupMessagingReject(400, 'JSON request body must be an object');
    }
    return (array)$input;
}

/** Matches JavaScript String.trim(), including Unicode whitespace and BOM. */
function groupMessagingTrim(string $value): string
{
    $space = '[\x{0009}-\x{000D}\x{0020}\x{00A0}\x{1680}\x{2000}-\x{200A}\x{2028}\x{2029}\x{202F}\x{205F}\x{3000}\x{FEFF}]';
    $trimmed = preg_replace('/^' . $space . '+|' . $space . '+$/u', '', $value);
    if ($trimmed === null) {
        groupMessagingReject(400, 'Invalid UTF-8 text');
    }
    return $trimmed;
}

function groupMessagingText($value): string
{
    if (!is_string($value)) {
        groupMessagingReject(400, 'Message text must be a string');
    }
    $text = groupMessagingTrim($value);
    if ($text === '') {
        groupMessagingReject(400, 'Message cannot be empty');
    }
    // Unicode code points, matching Array.from(text).length in the frontend.
    if (preg_match_all('/[\s\S]/u', $text) > 2000) {
        groupMessagingReject(400, 'Message must be 2000 characters or fewer');
    }
    return $text;
}

function groupMessagingId($value): string
{
    if (!is_string($value) && !is_int($value)) {
        groupMessagingReject(400, 'A valid conversationId is required');
    }
    $id = (string)$value;
    if (!preg_match('/^[1-9][0-9]{0,9}$/D', $id)
        || (strlen($id) === 10 && strcmp($id, '4294967295') > 0)) {
        groupMessagingReject(400, 'A valid conversationId is required');
    }
    return $id;
}

/** Nonmembers get the same response as a nonexistent conversation. */
function groupMessagingRequireMember(PDO $database, string $id, string $uuid): void
{
    $statement = $database->prepare(
        'SELECT 1 FROM groupConversationMembers
         WHERE conversationId = :id AND userUuid = :uuid'
    );
    $statement->execute([':id' => $id, ':uuid' => $uuid]);
    if ($statement->fetchColumn() === false) {
        groupMessagingReject(404, 'Conversation not found');
    }
}

function groupMessagingInsert(PDO $database, string $id, array $user, string $text): array
{
    $statement = $database->prepare(
        'INSERT INTO groupMessages (conversationId, senderUuid, messageText)
         VALUES (:id, :sender, :text)'
    );
    $statement->execute([':id' => $id, ':sender' => $user['uuid'], ':text' => $text]);
    $messageId = $database->lastInsertId();
    $statement = $database->prepare('SELECT createdAt FROM groupMessages WHERE messageId = :id');
    $statement->execute([':id' => $messageId]);
    return [
        'messageId' => $messageId,
        'senderUsername' => $user['username'],
        'messageText' => $text,
        'createdAt' => $statement->fetchColumn(),
    ];
}
