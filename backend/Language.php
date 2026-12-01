<?php

declare(strict_types=1);

const DEFAULT_LANGUAGE = 'en-US';
const SUPPORTED_LANGUAGES = [
    'en-US',
    'en-GB',
    'de-DE',
    'fr-FR',
    'pt-BR',
    'pt-PT',
];

function normalizeLanguage(string $language): ?string
{
    $aliases = [
        'en' => 'en-US',
        'en-us' => 'en-US',
        'en-uk' => 'en-GB',
        'en-gb' => 'en-GB',
        'de' => 'de-DE',
        'de-de' => 'de-DE',
        'fr' => 'fr-FR',
        'fr-fr' => 'fr-FR',
        'pt' => 'pt-BR',
        'pt-br' => 'pt-BR',
        'pt-pt' => 'pt-PT',
    ];

    $normalized = strtolower(trim($language));
    if (isset($aliases[$normalized])) {
        return $aliases[$normalized];
    }

    return null;
}

function resolveAcceptedLanguage(?string $acceptLanguage): string
{
    if ($acceptLanguage === null || trim($acceptLanguage) === '') {
        return DEFAULT_LANGUAGE;
    }

    $candidates = [];
    foreach (explode(',', $acceptLanguage) as $index => $candidate) {
        $parts = array_map('trim', explode(';', trim($candidate)));
        $locale = array_shift($parts);
        if ($locale === null || $locale === '' || $locale === '*') {
            continue;
        }

        $quality = 1.0;
        foreach ($parts as $parameter) {
            if (str_starts_with(strtolower($parameter), 'q=')) {
                $parsedQuality = filter_var(
                    substr($parameter, 2),
                    FILTER_VALIDATE_FLOAT
                );
                $quality = $parsedQuality === false ? 0.0 : (float)$parsedQuality;
            }
        }

        $candidates[] = [
            'locale' => $locale,
            'quality' => $quality,
            'index' => $index,
        ];
    }

    usort($candidates, static function (array $left, array $right): int {
        $qualityComparison = $right['quality'] <=> $left['quality'];
        return $qualityComparison !== 0
            ? $qualityComparison
            : $left['index'] <=> $right['index'];
    });

    foreach ($candidates as $candidate) {
        if ($candidate['quality'] <= 0) {
            continue;
        }

        $language = normalizeLanguage($candidate['locale']);
        if ($language !== null) {
            return $language;
        }

        $baseLanguage = explode('-', strtolower($candidate['locale']), 2)[0];
        $language = normalizeLanguage($baseLanguage);
        if ($language !== null) {
            return $language;
        }
    }

    return DEFAULT_LANGUAGE;
}
