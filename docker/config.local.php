<?php

// Database settings for Docker. The values come from docker-compose.yml.
return [
    'localhost' => [
        'dbHost' => getenv('DB_HOST'),
        'dbName' => getenv('DB_NAME'),
        'dbUser' => getenv('DB_USER'),
        'dbPass' => getenv('DB_PASS'),
        'baseUrl' => getenv('BASE_URL'),
    ],
];
