<?php
declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function fail(int $code, string $message): never
{
    http_response_code($code);
    echo json_encode([
        'success' => false,
        'error' => $message,
    ]);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    fail(405, 'Method not allowed');
}

// Reject forged cross-site requests before doing any work.
requireCsrfToken();

try {
    $database = getDatabaseConnection();

    // Identify the user from the existing login session.
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        fail(401, 'Authentication required');
    }

    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        fail(400, 'Invalid JSON request body');
    }

    $storyId = filter_var(
        $input['storyId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );

    $rating = filter_var(
        $input['rating'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1, 'max_range' => 5]]
    );

    if ($storyId === false || $storyId === null) {
        fail(400, 'Valid storyId is required');
    }

    if ($rating === false || $rating === null) {
        fail(400, 'Rating must be an integer between 1 and 5');
    }

    // Only allow ratings for published stories.
    $statement = $database->prepare(
        "SELECT storyId
         FROM stories
         WHERE storyId = :storyId AND status = 'published'"
    );

    $statement->execute([':storyId' => $storyId]);

    if (!$statement->fetch()) {
        fail(404, 'Story not found');
    }

    // The unique (storyId, userId) index prevents duplicates.
    $statement = $database->prepare(
        "INSERT INTO storyRatings (storyId, userId, rating)
         VALUES (:storyId, :userId, :rating)
         ON DUPLICATE KEY UPDATE
             rating = VALUES(rating),
             updatedAt = CURRENT_TIMESTAMP"
    );

    $statement->execute([
        ':storyId' => $storyId,
        ':userId' => $user['uuid'],
        ':rating' => $rating,
    ]);

    // Retrieve the updated overall rating.
    $statement = $database->prepare(
        "SELECT ROUND(AVG(rating), 1) AS averageRating,
                COUNT(*) AS ratingCount
         FROM storyRatings
         WHERE storyId = :storyId"
    );

    $statement->execute([':storyId' => $storyId]);
    $summary = $statement->fetch();

    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
        'userRating' => $rating,
        'rating' => $summary['averageRating'] === null
            ? null
            : (float)$summary['averageRating'],
        'ratingCount' => (int)$summary['ratingCount'],
    ]);

} catch (Throwable $exception) {
    error_log('Submit rating error: ' . $exception->getMessage());
    fail(500, 'Unable to submit rating');
}
