import { DEFAULT_LOCALE, LOCALE_ALIASES, SUPPORTED_LOCALES } from '../locales/index.js'

export function resolveLocale(value) {
  if (typeof value !== 'string') return DEFAULT_LOCALE

  const requested = value
    .split(',')
    .map((candidate, index) => {
      const [rawLocale, ...parameters] = candidate.toLowerCase().split(';')
      let quality = 1
      for (const parameter of parameters) {
        const trimmed = parameter.trim()
        if (trimmed.startsWith('q=')) {
          const value = trimmed.slice(2)
          quality = /^(?:0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.test(value) ? Number(value) : 0
        }
      }
      return { locale: rawLocale.trim(), quality, index }
    })
    .filter(({ locale }) => locale)
    .sort((left, right) => right.quality - left.quality || left.index - right.index)

  for (const { locale: candidate, quality } of requested) {
    if (quality <= 0) continue
    if (Object.hasOwn(LOCALE_ALIASES, candidate)) return LOCALE_ALIASES[candidate]
    const base = candidate.split('-', 1)[0]
    const supportedBase = SUPPORTED_LOCALES.find(
      (locale) => locale.toLowerCase().startsWith(`${base}-`),
    )
    if (supportedBase) return supportedBase
  }

  return DEFAULT_LOCALE
}

export function getBrowserLocale() {
  if (typeof navigator === 'undefined') return DEFAULT_LOCALE
  return resolveLocale(navigator.languages?.join(',') || navigator.language)
}
