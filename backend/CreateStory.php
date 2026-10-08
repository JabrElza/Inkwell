
<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';

header('Content-Type: application/json');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode([
        'success' => false,
        'error' => 'Method not allowed',
    ]);
    exit;
}

try {
    $database = getDatabaseConnection();

    // Determine which user is making the request from their session cookie.
    $user = findSessionUser($database, getSessionToken());

    if ($user === null) {
        http_response_code(401);
        echo json_encode([
            'success' => false,
            'error' => 'Authentication required',
        ]);
        exit;
    }

    // Read JSON sent by the frontend.
    $input = json_decode(file_get_contents('php://input'), true);

    if (!is_array($input)) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid JSON request body',
        ]);
        exit;
    }

    $storyTitle = trim((string)($input['storyTitle'] ?? ''));
    $genre = $input['genre'] ?? null;

    // Validate required fields.
    if ($storyTitle === '') {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Story title is required',
        ]);
        exit;
    }

    if ($genre !== null && (
        !is_string($genre) ||
        trim($genre) === '' ||
        strlen(trim($genre)) > 50
    )) {
        http_response_code(400);
        echo json_encode([
            'success' => false,
            'error' => 'Invalid story genre',
        ]);
        exit;
    }

    $genre = $genre === null ? null : trim($genre);

    // Create a new story in draft status.
    $statement = $database->prepare(
        'INSERT INTO stories (createdBy, storyTitle, genre, status)
         VALUES (:createdBy, :storyTitle, :genre, :status)'
    );

    $statement->execute([
        ':createdBy' => $user['uuid'],
        ':storyTitle' => $storyTitle,
        ':genre' => $genre,
        ':status' => 'draft',
    ]);

    $storyId = (int)$database->lastInsertId();

    http_response_code(201);
    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
    ]);

} catch (Throwable $exception) {
    error_log('Create story error: ' . $exception->getMessage());

    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => 'Unable to create story',
    ]);
}
