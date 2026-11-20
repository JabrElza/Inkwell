<?php

declare(strict_types=1);

// Match the chapter-wide text used by readablePages() in StoryView.jsx.
function searchableChapterText(string $html): string
{
    $document = new DOMDocument();
    $previous = libxml_use_internal_errors(true);
    try {
        $loaded = $document->loadHTML(
            '<!DOCTYPE html><html><head><meta charset="UTF-8"></head><body>' . $html . '</body></html>',
            LIBXML_NONET
        );
    } finally {
        libxml_clear_errors();
        libxml_use_internal_errors($previous);
    }
    if (!$loaded) {
        return '';
    }

    $body = $document->getElementsByTagName('body')->item(0);
    if ($body === null) {
        return '';
    }

    $parts = [];
    foreach ($body->childNodes as $node) {
        $text = preg_replace('/^\s+|\s+$/u', '', $node->textContent ?? '');
        if ($text !== null && $text !== '') {
            $parts[] = $text;
        }
    }
    return implode("\n", $parts);
}

function utf16Length(string $text): int
{
    return intdiv(strlen(mb_convert_encoding($text, 'UTF-16LE', 'UTF-8')), 2);
}

function storyTextMatches(string $text, string $query, int $chapterId, int $chapterNum): array
{
    $matches = [];
    $offset = 0;
    $position = 0;
    while (preg_match('/' . preg_quote($query, '/') . '/iu', $text, $found, PREG_OFFSET_CAPTURE, $offset) === 1) {
        $byteStart = $found[0][1];
        $byteLength = strlen($found[0][0]);
        $position += utf16Length(substr($text, $offset, $byteStart - $offset));
        $startPosition = $position;
        $position += utf16Length($found[0][0]);
        $matches[] = [
            'chapterId' => $chapterId,
            'chapterNum' => $chapterNum,
            'startPosition' => $startPosition,
            'endPosition' => $position,
        ];
        $offset = $byteStart + max($byteLength, 1);
    }
    return $matches;
}
