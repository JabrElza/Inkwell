<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';

function storedCoverPath(?string $url): ?string
{
    if ($url === null) {
        return null;
    }

    $prefix = rtrim(getSiteBaseUrl(), '/') . '/uploads/covers/';
    if (!str_starts_with($url, $prefix)) {
        return null;
    }

    $name = substr($url, strlen($prefix));
    if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $name)) {
        return null;
    }

    return dirname(__DIR__) . '/uploads/covers/' . $name;
}
