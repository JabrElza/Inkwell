<?php

declare(strict_types=1);
require_once __DIR__ . '/StatisticsEndpoint.php';

statisticsEndpoint('POST', 'Unable to record reading visit.', static function (PDO $database, string $userUuid): array {
    $input = json_decode(file_get_contents('php://input'), true);
    if (!is_array($input)) {
        throw new StatisticsError(400, 'Invalid JSON request body');
    }
    // Validate before creating storage or entering the write transaction.
    $visit = statisticsVisitInput($input);
    ensureStatisticsTables($database);
    return recordStatisticsVisit($database, $userUuid, $visit);
});
