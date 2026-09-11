<?php

declare(strict_types=1);

$dbHost = 'localhost';
$dbName = 'cse442_2026_fall_team_e_db';
$dbUser = 'YOUR_DATABASE_USERNAME';
$dbPass = 'YOUR_DATABASE_PASSWORD';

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