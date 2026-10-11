<?php

declare(strict_types=1);

const ALLOWED_GENRES = [
    'Action & Adventure',
    'Comedy',
    'Drama',
    'Fantasy',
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