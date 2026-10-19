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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    fail(405, 'Method not allowed');
}

$storyId = filter_var(
    $_GET['storyId'] ?? null,
    FILTER_VALIDATE_INT,
    ['options' => ['min_range' => 1]]
);

if ($storyId === false || $storyId === null) {
    fail(400, 'Valid storyId is required');
}

try {
    $database = getDatabaseConnection();

    // Verify that the story exists and is published.
    $statement = $database->prepare(
        "SELECT storyId
         FROM stories
         WHERE storyId = :storyId AND status = 'published'"
    );

    $statement->execute([':storyId' => $storyId]);

    if (!$statement->fetch()) {
        fail(404, 'Story not found');
    }

    // Retrieve the overall rating and number of ratings.
    $statement = $database->prepare(
        "SELECT ROUND(AVG(rating), 1) AS averageRating,
                COUNT(*) AS ratingCount
         FROM storyRatings
         WHERE storyId = :storyId"
    );

    $statement->execute([':storyId' => $storyId]);
    $summary = $statement->fetch();

    // Anonymous visitors can view the overall rating.
    $userRating = null;
    $user = findSessionUser($database, getSessionToken());

    if ($user !== null) {
        $statement = $database->prepare(
            "SELECT rating
             FROM storyRatings
             WHERE storyId = :storyId AND userId = :userId"
        );

        $statement->execute([
            ':storyId' => $storyId,
            ':userId' => $user['uuid'],
        ]);

        $savedRating = $statement->fetchColumn();

        if ($savedRating !== false) {
            $userRating = (int)$savedRating;
        }
    }

    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
        'rating' => $summary['averageRating'] === null
            ? null
            : (float)$summary['averageRating'],
        'ratingCount' => (int)$summary['ratingCount'],
        'userRating' => $userRating,
    ]);

} catch (Throwable $exception) {
    error_log('Get story rating error: ' . $exception->getMessage());
    fail(500, 'Unable to retrieve story rating');
}