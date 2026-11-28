<?php

declare(strict_types=1);

// No HTTP reset endpoint: operators must deliberately select a test database.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
if (($argv[1] ?? '') !== '--reset-statistics-fixtures' || getenv('AHA_STATISTICS_TEST_MODE') !== '1') {
    fwrite(STDERR, "Requires --reset-statistics-fixtures and AHA_STATISTICS_TEST_MODE=1\n");
    exit(1);
}
require_once __DIR__ . '/../backend/dbCredentials.php';
require_once __DIR__ . '/StatisticsFixtures.php';
try {
    echo json_encode(resetStatisticsFixtures(getDatabaseConnection()), JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES) . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL);
    exit(1);
}
