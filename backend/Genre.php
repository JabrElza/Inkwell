<?php

declare(strict_types=1);

const ALLOWED_GENRES = [
    'action_adventure',
    'comedy',
    'drama',
    'fantasy',
    'historical_fiction',
    'horror',
    'literary_fiction',
    'mystery',
    'romance',
    'sci_fi',
    'thriller',
    'young_adult',
    'fanfiction',
];

function isValidGenre(mixed $genre): bool
{
    return is_string($genre) && in_array($genre, ALLOWED_GENRES, true);
}