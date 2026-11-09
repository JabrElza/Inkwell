<?php

declare(strict_types=1);

/**
 * Qualifying reviews are comments on another author's published story.
 * Count distinct stories to prevent repeated comments on one story
 * from artificially increasing review priority.
 */
function getQualifyingReviewCount(PDO $database, string $userUuid): int
{
    if ($database->query("SHOW TABLES LIKE 'comments'")->fetchColumn() === false) {
        return 0;
    }

    $statement = $database->prepare(
        "SELECT COUNT(DISTINCT c.storyId)
         FROM comments c
         INNER JOIN stories s ON s.storyId = c.storyId
         WHERE c.userUuid = :reviewer
           AND s.createdBy <> :author
           AND s.status = 'published'"
    );

    $statement->execute([
        ':reviewer' => $userUuid,
        ':author' => $userUuid,
    ]);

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
            'message' => 'Your stories are receiving a visibility boost because you have reviewed another author’s story.',
        ];
    }

    return [
        'priority' => 'none',
        'boosted' => false,
        'boostScore' => 0,
        'message' => 'Review another author’s story to earn increased visibility for your stories.',
    ];
}
