<?php

declare(strict_types=1);
require_once __DIR__ . '/StatisticsEndpoint.php';

statisticsEndpoint('GET', 'Unable to load chapter statistics.', static function (PDO $database, string $userUuid): array {
    $chapterId = statisticsId($_GET['chapterId'] ?? null, 'chapterId');
    ensureStatisticsTables($database);
    return getChapterStatistics($database, $userUuid, $chapterId);
});
