<?php

declare(strict_types=1);

function sendTextResponse(array $lines): never
{
    header('Content-Type: text/plain; charset=utf-8');
    echo implode(PHP_EOL, $lines);
    exit;
}