<?php

declare(strict_types=1);
require_once __DIR__ . '/StatisticsEndpoint.php';

statisticsEndpoint('GET', 'Unable to load story statistics.', static function (PDO $database, string $userUuid): array {
    $storyId = statisticsId($_GET['storyId'] ?? null, 'storyId');
    ensureStatisticsTables($database);
    return getStoryStatistics($database, $userUuid, $storyId);
});
