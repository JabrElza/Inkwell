<?php

declare(strict_types=1);

require_once __DIR__ . '/../backend/dbCredentials.php';

$defaultUsernames = ['A', 'B', 'C', 'D'];

// Verify request is from the correct host (aptitude.cse.buffalo.edu only)
$allowedHost = 'aptitude.cse.buffalo.edu';
$currentHost = $_SERVER['HTTP_HOST'] ?? '';

if ($currentHost !== $allowedHost) {
    header('Content-Type: application/json; charset=utf-8');
    http_response_code(403);
    echo json_encode(['success' => false, 'error' => 'Forbidden: Access from this route is not allowed']);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['success' => false, 'error' => 'Method not allowed']);
    exit;
}

$author = $_GET['author'] ?? null;
$title = $_GET['title'] ?? null;

// If no parameters provided, retrieve all stories from default users
if (($author === null || $author === '') && ($title === null || $title === '')) {
    try {
        $database = getDatabaseConnection();

        $placeholders = implode(',', array_fill(0, count($defaultUsernames), '?'));
        $statement = $database->prepare(
            "SELECT stories.storyId, stories.storyTitle, users.username
             FROM stories
             INNER JOIN users ON users.uuid = stories.createdBy
             WHERE users.username IN ($placeholders) AND stories.status = 'published'
             ORDER BY users.username ASC, stories.storyTitle ASC"
        );
        $statement->execute($defaultUsernames);
        $stories = $statement->fetchAll();

        if (empty($stories)) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'No published stories found for default users']);
            exit;
        }

        $storiesData = [];
        foreach ($stories as $story) {
            $storyId = (int)$story['storyId'];

            $chaptersStatement = $database->prepare(
                "SELECT chapterId, chapterTitle
                 FROM chapters
                 WHERE storyId = :storyId AND status = 'published'
                 ORDER BY chapterNum ASC, chapterId ASC"
            );
            $chaptersStatement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
            $chaptersStatement->execute();
            $chaptersRaw = $chaptersStatement->fetchAll();

            $chapters = [];
            foreach ($chaptersRaw as $chapter) {
                $chapters[(int)$chapter['chapterId']] = $chapter['chapterTitle'];
            }

            $storiesData[] = [
                'storyId' => $storyId,
                'author' => $story['username'],
                'title' => $story['storyTitle'],
                'chapters' => $chapters,
            ];
        }

        echo json_encode([
            'success' => true,
            'source' => 'default users',
            'users' => $defaultUsernames,
            'stories' => $storiesData,
        ]);
    } catch (Throwable $exception) {
        error_log('StoryGetter error: ' . $exception->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Unable to load stories']);
    }
    exit;
}

// If only title is provided, retrieve all stories with that title
if (($author === null || $author === '') && ($title !== null && $title !== '')) {
    try {
        $database = getDatabaseConnection();

        // Get all published stories with this title
        $statement = $database->prepare(
            "SELECT stories.storyId, users.username
             FROM stories
             INNER JOIN users ON users.uuid = stories.createdBy
             WHERE stories.storyTitle = :title AND stories.status = 'published'
             ORDER BY users.username ASC"
        );
        $statement->bindValue(':title', $title, PDO::PARAM_STR);
        $statement->execute();
        $stories = $statement->fetchAll();

        if (empty($stories)) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'No published stories found with this title']);
            exit;
        }

        $storiesData = [];
        foreach ($stories as $story) {
            $storyId = (int)$story['storyId'];

            // Get all published chapters for this story
            $chaptersStatement = $database->prepare(
                "SELECT chapterId, chapterTitle
                 FROM chapters
                 WHERE storyId = :storyId AND status = 'published'
                 ORDER BY chapterNum ASC, chapterId ASC"
            );
            $chaptersStatement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
            $chaptersStatement->execute();
            $chaptersRaw = $chaptersStatement->fetchAll();

            // Build chapters array with chapterId as key and chapterTitle as value
            $chapters = [];
            foreach ($chaptersRaw as $chapter) {
                $chapters[(int)$chapter['chapterId']] = $chapter['chapterTitle'];
            }

            $storiesData[] = [
                'storyId' => $storyId,
                'author' => $story['username'],
                'chapters' => $chapters,
            ];
        }

        echo json_encode([
            'success' => true,
            'title' => $title,
            'stories' => $storiesData,
        ]);
    } catch (Throwable $exception) {
        error_log('StoryGetter error: ' . $exception->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Unable to load stories']);
    }
    exit;
}

// If only author is provided, retrieve all stories by that author
if (($author !== null && $author !== '') && ($title === null || $title === '')) {
    try {
        $database = getDatabaseConnection();

        // Get all published stories by the author
        $statement = $database->prepare(
            "SELECT stories.storyId, stories.storyTitle
             FROM stories
             INNER JOIN users ON users.uuid = stories.createdBy
             WHERE users.username = :author AND stories.status = 'published'
             ORDER BY stories.storyTitle ASC"
        );
        $statement->bindValue(':author', $author, PDO::PARAM_STR);
        $statement->execute();
        $stories = $statement->fetchAll();

        if (empty($stories)) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'No published stories found for this author']);
            exit;
        }

        $storiesData = [];
        foreach ($stories as $story) {
            $storyId = (int)$story['storyId'];

            // Get all published chapters for this story
            $chaptersStatement = $database->prepare(
                "SELECT chapterId, chapterTitle
                 FROM chapters
                 WHERE storyId = :storyId AND status = 'published'
                 ORDER BY chapterNum ASC, chapterId ASC"
            );
            $chaptersStatement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
            $chaptersStatement->execute();
            $chaptersRaw = $chaptersStatement->fetchAll();

            // Build chapters array with chapterId as key and chapterTitle as value
            $chapters = [];
            foreach ($chaptersRaw as $chapter) {
                $chapters[(int)$chapter['chapterId']] = $chapter['chapterTitle'];
            }

            $storiesData[] = [
                'storyId' => $storyId,
                'storyTitle' => $story['storyTitle'],
                'chapters' => $chapters,
            ];
        }

        echo json_encode([
            'success' => true,
            'author' => $author,
            'stories' => $storiesData,
        ]);
    } catch (Throwable $exception) {
        error_log('StoryGetter error: ' . $exception->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Unable to load stories']);
    }
    exit;
}

// If both author and title are provided, retrieve the specific story with its chapters
if (($author !== null && $author !== '') && ($title !== null && $title !== '')) {
    try {
        $database = getDatabaseConnection();

        // Find the story by author username and story title
        $statement = $database->prepare(
            "SELECT stories.storyId
             FROM stories
             INNER JOIN users ON users.uuid = stories.createdBy
             WHERE users.username = :author AND stories.storyTitle = :title AND stories.status = 'published'
             LIMIT 1"
        );
        $statement->bindValue(':author', $author, PDO::PARAM_STR);
        $statement->bindValue(':title', $title, PDO::PARAM_STR);
        $statement->execute();
        $story = $statement->fetch();

        if ($story === false) {
            http_response_code(404);
            echo json_encode(['success' => false, 'error' => 'Story not found']);
            exit;
        }

        $storyId = (int)$story['storyId'];

        // Get all published chapters for this story
        $statement = $database->prepare(
            "SELECT chapterId, chapterTitle
             FROM chapters
             WHERE storyId = :storyId AND status = 'published'
             ORDER BY chapterNum ASC, chapterId ASC"
        );
        $statement->bindValue(':storyId', $storyId, PDO::PARAM_INT);
        $statement->execute();
        $chaptersRaw = $statement->fetchAll();

        // Build chapters array with chapterId as key and chapterTitle as value
        $chapters = [];
        foreach ($chaptersRaw as $chapter) {
            $chapters[(int)$chapter['chapterId']] = $chapter['chapterTitle'];
        }

        echo json_encode([
            'success' => true,
            'storyId' => $storyId,
            'chapters' => $chapters,
        ]);
    } catch (Throwable $exception) {
        error_log('StoryGetter error: ' . $exception->getMessage());
        http_response_code(500);
        echo json_encode(['success' => false, 'error' => 'Unable to load story']);
    }
}
