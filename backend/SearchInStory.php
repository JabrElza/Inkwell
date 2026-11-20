<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/StorySearchText.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function searchResponse(int $status, array $body): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    searchResponse(405, ['success' => false, 'error' => 'Method not allowed']);
}

try {
    $database = getDatabaseConnection();
    if (findSessionUser($database, getSessionToken()) === null) {
        searchResponse(401, ['success' => false, 'error' => 'Sign in required']);
    }

    $storyId = filter_var(
        $_GET['storyId'] ?? null,
        FILTER_VALIDATE_INT,
        ['options' => ['min_range' => 1]]
    );
    if ($storyId === false || $storyId === null) {
        searchResponse(400, ['success' => false, 'error' => 'Valid storyId is required']);
    }

    if (!isset($_GET['q']) || !is_string($_GET['q']) || !mb_check_encoding($_GET['q'], 'UTF-8')) {
        searchResponse(400, ['success' => false, 'error' => 'Search term is required']);
    }
    $query = trim($_GET['q']);
    if ($query === '') {
        searchResponse(400, ['success' => false, 'error' => 'Search term is required']);
    }
    if (utf16Length($query) >= 1000) {
        searchResponse(400, ['success' => false, 'error' => 'Enter a search term smaller than 1000 characters']);
    }

    $story = $database->prepare("SELECT 1 FROM stories WHERE storyId = :storyId AND status = 'published'");
    $story->execute([':storyId' => $storyId]);
    if ($story->fetchColumn() === false) {
        searchResponse(404, ['success' => false, 'error' => 'Story not found']);
    }

    $statement = $database->prepare(
        "SELECT chapterId, chapterNum, chapterBody
         FROM chapters
         WHERE storyId = :storyId AND status = 'published'
         ORDER BY chapterNum, chapterId"
    );
    $statement->execute([':storyId' => $storyId]);

    $matches = [];
    foreach ($statement->fetchAll() as $chapter) {
        $text = searchableChapterText($chapter['chapterBody']);
        array_push($matches, ...storyTextMatches($text, $query, (int)$chapter['chapterId'], (int)$chapter['chapterNum']));
    }

    echo json_encode([
        'success' => true,
        'storyId' => $storyId,
        'query' => $query,
        'total' => count($matches),
        'matches' => $matches,
    ]);
} catch (Throwable $exception) {
    error_log('Search in story error: ' . $exception->getMessage());
    searchResponse(500, ['success' => false, 'error' => 'Unable to search this story']);
}
