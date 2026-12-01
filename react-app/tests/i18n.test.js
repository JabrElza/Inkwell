import { beforeAll, describe, expect, it } from 'vitest'
import i18n from '../src/i18n/index.js'
import { resolveLocale } from '../src/i18n/resolveLocale.js'
import { DEFAULT_LOCALE, resources, SUPPORTED_LOCALES } from '../src/locales/index.js'
import { setLanguage } from '../src/lib/api.js'
import { genreLabel, localizedGenreOptions } from '../src/lib/tagRepository.js'

function keyPaths(value, prefix = '') {
  return Object.entries(value).flatMap(([key, child]) => {
    const path = prefix ? `${prefix}.${key}` : key
    return typeof child === 'object' && child !== null
      ? keyPaths(child, path)
      : [path]
  })
}

describe('locale resolution', () => {
  it('uses English (US) as the fallback', () => {
    expect(resolveLocale()).toBe(DEFAULT_LOCALE)
    expect(resolveLocale('')).toBe(DEFAULT_LOCALE)
  })

  it('normalizes legacy and supported English locale codes', () => {
    expect(resolveLocale('en-UK')).toBe('en-GB')
    expect(resolveLocale('en-GB')).toBe('en-GB')
    expect(resolveLocale('en-US')).toBe('en-US')
  })

  it('resolves German, French, and Portuguese locales', () => {
    expect(resolveLocale('de')).toBe('de-DE')
    expect(resolveLocale('de-DE')).toBe('de-DE')
    expect(resolveLocale('de-CH')).toBe('de-DE')
    expect(resolveLocale('de-AT')).toBe('de-DE')
    expect(resolveLocale('fr')).toBe('fr-FR')
    expect(resolveLocale('fr-CA')).toBe('fr-FR')
    expect(resolveLocale('pt')).toBe('pt-BR')
    expect(resolveLocale('pt-BR')).toBe('pt-BR')
    expect(resolveLocale('pt-PT')).toBe('pt-PT')
    expect(resolveLocale('pt-MZ')).toBe('pt-BR')
  })

  it('handles unrecognized country variants by selecting the first supported variant of that language', () => {
    expect(resolveLocale('en-AU')).toBe('en-US')
    expect(resolveLocale('en-NZ')).toBe('en-US')
    expect(resolveLocale('de-CH')).toBe('de-DE')
    expect(resolveLocale('de-AT')).toBe('de-DE')
    expect(resolveLocale('pt-MZ')).toBe('pt-BR')
  })
})

describe('locale catalogs', () => {
  beforeAll(async () => {
    await i18n.changeLanguage(DEFAULT_LOCALE)
  })

  it('provides the same translation keys for every supported locale', () => {
    const referenceKeys = keyPaths(resources[DEFAULT_LOCALE].translation).sort()
    for (const locale of SUPPORTED_LOCALES) {
      expect(keyPaths(resources[locale].translation).sort()).toEqual(referenceKeys)
    }
  })

  it('uses a visible spelling difference for the UK locale', async () => {
    await i18n.changeLanguage('en-US')
    expect(i18n.t('home.uncategorized')).toBe('Uncategorized')
    await i18n.changeLanguage('en-GB')
    expect(i18n.t('home.uncategorized')).toBe('Uncategorised')
    expect(i18n.t('editor.textColor')).toBe('Text Colour')
  })

  it.each([
    ['de-DE', 'Sprache'],
    ['fr-FR', 'Langue'],
    ['pt-BR', 'Língua'],
    ['pt-PT', 'Língua'],
  ])('loads the %s catalog', async (locale, languageLabel) => {
    await i18n.changeLanguage(locale)
    expect(i18n.t('common.language')).toBe(languageLabel)
  })

  it.each([
    ['de-DE', 'Statistiken', 'Veröffentlichte Geschichten', 'Verdiente Abzeichen'],
    ['fr-FR', 'Statistiques', 'Histoires publiées', 'Badges obtenus'],
    ['pt-BR', 'Estatísticas', 'Histórias publicadas', 'Distintivos conquistados'],
    ['pt-PT', 'Estatísticas', 'Histórias publicadas', 'Distintivos conquistados'],
  ])('localizes profile statistics for %s', async (locale, title, stories, badges) => {
    await i18n.changeLanguage(locale)
    expect(i18n.t('profile.statisticsTitle')).toBe(title)
    expect(i18n.t('profile.publishedStories')).toBe(stories)
    expect(i18n.t('profile.badgesEarned')).toBe(badges)
  })

  it.each([
    ['de-DE', 'Science-Fiction', 'Historischer Roman'],
    ['fr-FR', 'Science-fiction', 'Fiction historique'],
    ['pt-BR', 'Ficção científica', 'Ficção histórica'],
    ['pt-PT', 'Ficção científica', 'Ficção histórica'],
  ])('localizes stored genre names for %s', async (locale, scienceFiction, historicalFiction) => {
    await i18n.changeLanguage(locale)
    expect(genreLabel('Science Fiction', i18n.t)).toBe(scienceFiction)
    expect(genreLabel('historical_fiction', i18n.t)).toBe(historicalFiction)
  })

  it('sorts genre options by their localized labels', async () => {
    await i18n.changeLanguage('de-DE')
    const labels = localizedGenreOptions(i18n.t).map(({ label }) => label)
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b)))
  })

  it('keeps interpolation variables in every catalog', () => {
    const variables = (value) => (value.match(/{{\s*[^}]+\s*}}/g) || []).sort()
    const visit = (reference, translated, path = '') => {
      for (const [key, value] of Object.entries(reference)) {
        const nextPath = path ? `${path}.${key}` : key
        if (typeof value === 'object' && value !== null) {
          visit(value, translated[key], nextPath)
        } else {
          expect(
            variables(translated[key]),
            `Interpolation mismatch at ${nextPath}`,
          ).toEqual(variables(value))
        }
      }
    }

    for (const locale of SUPPORTED_LOCALES) {
      visit(resources[DEFAULT_LOCALE].translation, resources[locale].translation)
    }
  })

  it('contains no damaged translation placeholders', () => {
    const damaged = /(?:placeholder|placehelder|protected|proted|protégé)\d*/i
    const values = (translation) => Object.values(translation).flatMap((value) => (
      typeof value === 'object' && value !== null ? values(value) : [String(value)]
    ))
    for (const locale of SUPPORTED_LOCALES) {
      expect(values(resources[locale].translation)).not.toContainEqual(
        expect.stringMatching(damaged),
      )
    }
  })
})

describe('language persistence', () => {
  it('posts the selected locale to the future backend endpoint as form data', async () => {
    const originalFetch = globalThis.fetch
    let request
    globalThis.fetch = async (url, options) => {
      request = { url, options }
      return new Response(JSON.stringify({ success: true }), { status: 200 })
    }

    try {
      await setLanguage('en-GB')
      expect(request.url).toBe('backend/SetLanguage.php')
      expect(request.options.method).toBe('POST')
      expect(request.options.credentials).toBe('include')
      expect(request.options.body).toBeInstanceOf(FormData)
      expect(request.options.body.get('language')).toBe('en-GB')
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  it('does not report persistence success for a rejected backend response', async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = async () => new Response(
      JSON.stringify({ success: false, error: 'Unsupported language' }),
      { status: 400 },
    )

    try {
      await expect(setLanguage('xx')).rejects.toThrow('Unsupported language')
    } finally {
      globalThis.fetch = originalFetch
    }
  })
})
