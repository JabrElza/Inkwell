<?php

declare(strict_types=1);

const PROFILE_PICTURE_MAX_BYTES = 2 * 1024 * 1024;

function profilePictureDirectory(): string
{
    return dirname(__DIR__) . '/uploads/profiles';
}

function isValidProfilePictureName(?string $name): bool
{
    return $name !== null && preg_match('/^[a-f0-9]{32}\.(jpg|png)$/', $name) === 1;
}

function ensureProfilePicturesTable(PDO $database): void
{
    $database->exec(
        'CREATE TABLE IF NOT EXISTS profilePictures (
            uuid CHAR(36) NOT NULL PRIMARY KEY,
            fileName VARCHAR(64) NOT NULL,
            updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
        )'
    );
}

function storedProfilePictureName(PDO $database, string $uuid): ?string
{
    ensureProfilePicturesTable($database);

    $statement = $database->prepare('SELECT fileName FROM profilePictures WHERE uuid = :uuid');
    $statement->execute([':uuid' => $uuid]);
    $name = $statement->fetchColumn();

    return is_string($name) && isValidProfilePictureName($name) ? $name : null;
}

function profilePictureUrl(PDO $database, string $uuid): ?string
{
    $name = storedProfilePictureName($database, $uuid);
    if ($name === null) {
        return null;
    }

    return rtrim(getSiteBaseUrl(), '/') . '/uploads/profiles/' . $name;
}
