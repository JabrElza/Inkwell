<?php

declare(strict_types=1);

/**
 * Every response here depends on the caller's session/account state, so it must
 * never be cached by the browser or any intermediary (proxy, CDN, etc.) — doing
 * so could leak one user's data to another or show stale auth/profile state.
 */
function sendNoCacheHeaders(): void
{
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
}

function sendTextResponse(array $lines): never
{
    sendNoCacheHeaders();
    header('Content-Type: text/plain; charset=utf-8');
    echo implode(PHP_EOL, $lines);
    exit;
}