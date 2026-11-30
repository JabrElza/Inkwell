import { DEFAULT_LOCALE, LOCALE_ALIASES, SUPPORTED_LOCALES } from '../locales/index.js'

export function resolveLocale(value) {
  if (typeof value !== 'string') return DEFAULT_LOCALE

  const requested = value
    .split(',')
    .map((candidate, index) => {
      const [locale, ...parameters] = candidate.trim().toLowerCase().split(';')
      const qualityParameter = parameters.find((parameter) => parameter.trim().startsWith('q='))
      const quality = qualityParameter
        ? Number.parseFloat(qualityParameter.trim().slice(2))
        : 1
      return { locale, quality: Number.isFinite(quality) ? quality : 0, index }
    })
    .filter(({ locale }) => locale)
    .sort((left, right) => right.quality - left.quality || left.index - right.index)

  for (const { locale: candidate, quality } of requested) {
    if (quality <= 0) continue
    if (LOCALE_ALIASES[candidate]) return LOCALE_ALIASES[candidate]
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
