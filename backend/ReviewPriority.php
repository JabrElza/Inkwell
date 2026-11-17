<?php

declare(strict_types=1);

/**
 * Count distinct published stories belonging to other authors
 * that the user has reviewed through comments or annotations.
 * Multiple interactions with the same story count only once.
 */
function getQualifyingReviewCount(PDO $database, string $userUuid): int
{
    $hasComments = $database->query("SHOW TABLES LIKE 'comments'")->fetchColumn() !== false;
    $hasAnnotations = $database->query("SHOW TABLES LIKE 'annotations'")->fetchColumn() !== false;

    if (!$hasComments && !$hasAnnotations) {
        return 0;
    }

    $queries = [];

    if ($hasComments) {
        $queries[] = "
            SELECT c.storyId
            FROM comments c
            INNER JOIN stories s ON s.storyId = c.storyId
            WHERE c.userUuid = :commentReviewer
              AND s.createdBy <> :commentAuthor
              AND s.status = 'published'
        ";
    }

    if ($hasAnnotations) {
        $queries[] = "
            SELECT ch.storyId
            FROM annotations a
            INNER JOIN chapters ch ON ch.chapterId = a.chapterId
            INNER JOIN stories s ON s.storyId = ch.storyId
            WHERE a.userUuid = :annotationReviewer
              AND s.createdBy <> :annotationAuthor
              AND s.status = 'published'
              AND ch.status = 'published'
        ";
    }

    $sql = "SELECT COUNT(DISTINCT reviewed.storyId)
            FROM (" . implode(" UNION ALL ", $queries) . ") reviewed";

    $statement = $database->prepare($sql);

    $params = [];

    if ($hasComments) {
        $params[':commentReviewer'] = $userUuid;
        $params[':commentAuthor'] = $userUuid;
    }

    if ($hasAnnotations) {
        $params[':annotationReviewer'] = $userUuid;
        $params[':annotationAuthor'] = $userUuid;
    }

    $statement->execute($params);

    return (int)$statement->fetchColumn();
}

function reviewPriorityFromCount(int $count): array
{
    if ($count >= 5) {
        return [
            'priority' => 'high',
            'boosted' => true,
            'boostScore' => 2,
            'message' => 'Your stories are receiving increased visibility because you have reviewed five or more other stories.',
        ];
    }

    if ($count >= 1) {
        return [
            'priority' => 'standard',
            'boosted' => true,
            'boostScore' => 1,
            'message' => 'Your stories are receiving a visibility boost because you have reviewed another author\'s story.',
        ];
    }

    return [
        'priority' => 'none',
        'boosted' => false,
        'boostScore' => 0,
        'message' => 'Review another author\'s story to earn increased visibility for your stories.',
    ];
}
