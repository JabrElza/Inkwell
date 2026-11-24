<?php
declare(strict_types=1);

// Preserve an existing city column (including any previously seeded test data).
function ensureCityColumn(PDO $database): void
{
    if ($database->query("SHOW COLUMNS FROM profiles LIKE 'city'")->fetch() !== false) {
        return;
    }
    try {
        $database->exec('ALTER TABLE profiles ADD COLUMN city VARCHAR(100) NULL DEFAULT NULL');
    } catch (PDOException $exception) {
        // Another request may have added the column concurrently.
        if ((int)($exception->errorInfo[1] ?? 0) !== 1060) {
            throw $exception;
        }
    }
}
