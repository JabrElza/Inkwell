<?php

declare(strict_types=1);

const THEME_PREFERENCES = ['auto', 'default', 'thanksgiving', 'christmas', 'new_years'];

// Existing and newly registered accounts default to automatic holiday styling.
function ensureThemePreferenceColumn(PDO $database): void
{
    if ($database->query("SHOW COLUMNS FROM users LIKE 'themePreference'")->fetch() !== false) {
        return;
    }
    try {
        $database->exec("ALTER TABLE users ADD COLUMN themePreference VARCHAR(20) NOT NULL DEFAULT 'auto'");
    } catch (PDOException $exception) {
        // Another request may have created the column concurrently.
        if ((int)($exception->errorInfo[1] ?? 0) !== 1060) {
            throw $exception;
        }
    }
}

function isValidThemePreference(mixed $value): bool
{
    return is_string($value) && in_array($value, THEME_PREFERENCES, true);
}

function themePreferenceResponse(array $body, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($body);
    exit;
}
