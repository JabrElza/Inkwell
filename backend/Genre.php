<?php

declare(strict_types=1);

const ALLOWED_GENRES = [
    'Action & Adventure',
    'Comedy',
    'Drama',
    'Fantasy',
    'Fiction',
    'Historical Fiction',
    'Horror',
    'Literary Fiction',
    'Mystery',
    'Romance',
    'Science Fiction',
    'Thriller',
    'Young Adult',
    'Fanfiction',
];

function isValidGenre(mixed $genre): bool
{
    return is_string($genre)
        && in_array(trim($genre), ALLOWED_GENRES, true);
}

function parseStoryGenres(array $input): ?array
{
    $values = array_key_exists('genres', $input)
        ? $input['genres']
        : (($input['genre'] ?? null) === null ? [] : [$input['genre']]);

    if (!is_array($values) || array_values($values) !== $values) {
        return null;
    }

    $genres = [];
    foreach ($values as $value) {
        if (!isValidGenre($value)) {
            return null;
        }
        $genre = trim($value);
        if (!in_array($genre, $genres, true)) {
            $genres[] = $genre;
        }
    }

    return $genres;
}

function replaceStoryGenres(PDO $database, int $storyId, array $genres): void
{
    $delete = $database->prepare('DELETE FROM storyGenres WHERE storyId = :storyId');
    $delete->execute([':storyId' => $storyId]);

    $insert = $database->prepare(
        'INSERT INTO storyGenres (storyId, genre) VALUES (:storyId, :genre)'
    );
    foreach ($genres as $genre) {
        $insert->execute([':storyId' => $storyId, ':genre' => $genre]);
    }
}

function genresForStories(PDO $database, array $storyIds): array
{
    if ($storyIds === []) {
        return [];
    }

    $placeholders = implode(',', array_fill(0, count($storyIds), '?'));
    $statement = $database->prepare(
        "SELECT storyId, genre FROM storyGenres WHERE storyId IN ($placeholders) ORDER BY genre"
    );
    $statement->execute($storyIds);

    $genres = [];
    foreach ($statement->fetchAll() as $row) {
        $genres[(int)$row['storyId']][] = $row['genre'];
    }
    return $genres;
}
