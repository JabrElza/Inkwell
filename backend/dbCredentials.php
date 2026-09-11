<?php

declare(strict_types=1);

$configPath = __DIR__ . '/config.local.php';

if (!file_exists($configPath)) {
    throw new RuntimeException('Missing database config file: ' . $configPath);
}

$config = require $configPath;

$dbHost = $config['dbHost'];
$dbName = $config['dbName'];
$dbUser = $config['dbUser'];
$dbPass = $config['dbPass'];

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