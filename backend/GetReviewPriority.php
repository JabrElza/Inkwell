<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/ReviewPriority.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function priorityResponse(int $status, string $message): void
{
    http_response_code($status);
    echo json_encode(['success' => false, 'error' => $message]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    priorityResponse(405, 'Method not allowed');
}

try {
    $database = getDatabaseConnection();
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        priorityResponse(401, 'Authentication required');
    }

    $count = getQualifyingReviewCount($database, $user['uuid']);
    $priority = reviewPriorityFromCount($count);

    echo json_encode([
        'success' => true,
        'reviewCount' => $count,
        'priority' => $priority['priority'],
        'boosted' => $priority['boosted'],
        'boostScore' => $priority['boostScore'],
        'message' => $priority['message'],
    ]);
} catch (Throwable $exception) {
    error_log('Get review priority error: ' . $exception->getMessage());
    priorityResponse(500, 'Unable to retrieve review priority');
}
