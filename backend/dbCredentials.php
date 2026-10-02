<?php

declare(strict_types=1);

$configPath = __DIR__ . '/config.local.php';

if (!file_exists($configPath)) {
    throw new RuntimeException('Missing database config file: ' . $configPath);
}

// Keyed by host so the same codebase/config file works unmodified on every deployment.
$configByHost = require $configPath;

function resolveDatabaseConfig(array $configByHost): array
{
    $host = strtolower(explode(':', $_SERVER['HTTP_HOST'] ?? $_SERVER['SERVER_NAME'] ?? 'localhost')[0]);

    foreach ($configByHost as $knownHost => $config) {
        if ($host === $knownHost || str_ends_with($host, '.' . $knownHost)) {
            return $config;
        }
    }

    if (isset($configByHost['localhost'])) {
        return $configByHost['localhost'];
    }

    throw new RuntimeException('No database config found for host: ' . $host);
}

$dbConfig = resolveDatabaseConfig($configByHost);

$dbHost = $dbConfig['dbHost'];
$dbName = $dbConfig['dbName'];
$dbUser = $dbConfig['dbUser'];
$dbPass = $dbConfig['dbPass'];
$siteBaseUrl = $dbConfig['baseUrl'];

function getDatabaseConnection(): PDO
{
    global $dbHost, $dbName, $dbUser, $dbPass;

    $dsn = "mysql:host={$dbHost};dbname={$dbName};charset=utf8mb4";

    return new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

function getSiteBaseUrl(): string
{
    global $siteBaseUrl;

    return $siteBaseUrl;
}