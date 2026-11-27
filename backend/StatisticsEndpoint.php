<?php

declare(strict_types=1);

require_once __DIR__ . '/dbCredentials.php';
require_once __DIR__ . '/Auth.php';
require_once __DIR__ . '/Response.php';
require_once __DIR__ . '/StatisticsStorage.php';

function statisticsEndpoint(string $method, string $failure, callable $handle): never
{
    header('Content-Type: application/json; charset=utf-8');
    sendNoCacheHeaders();
    try {
        if (($_SERVER['REQUEST_METHOD'] ?? '') !== $method) {
            header('Allow: ' . $method);
            throw new StatisticsError(405, 'Method not allowed');
        }
        $database = getDatabaseConnection();
        $user = findSessionUser($database, getSessionToken());
        if ($user === null) {
            throw new StatisticsError(401, 'Authentication required');
        }
        if ($method === 'POST') {
            requireCsrfToken();
        }
        $result = $handle($database, $user['uuid']);
        http_response_code(200);
    } catch (StatisticsError $error) {
        http_response_code($error->status);
        $result = ['success' => false, 'error' => $error->getMessage()];
    } catch (Throwable $error) {
        error_log('Statistics endpoint error: ' . $error->getMessage());
        http_response_code(500);
        $result = ['success' => false, 'error' => $failure];
    }
    echo json_encode($result);
    exit;
}
