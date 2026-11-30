import { beforeAll, describe, expect, it } from 'vitest'
import i18n from '../src/i18n/index.js'
import { resolveLocale } from '../src/i18n/resolveLocale.js'
import { DEFAULT_LOCALE, resources, SUPPORTED_LOCALES } from '../src/locales/index.js'
import { setLanguage } from '../src/lib/api.js'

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
    expect(resolveLocale('de')).toBe(DEFAULT_LOCALE)
  })

  it('normalizes legacy and supported English locale codes', () => {
    expect(resolveLocale('en-UK')).toBe('en-GB')
    expect(resolveLocale('en-GB')).toBe('en-GB')
    expect(resolveLocale('en-US')).toBe('en-US')
  })

  it('honors Accept-Language quality values', () => {
    expect(resolveLocale('en-US;q=0.4, en-GB;q=0.9')).toBe('en-GB')
    expect(resolveLocale('en-GB;q=0, en-US;q=0.5')).toBe('en-US')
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
