import enGB from './en-GB.json'
import enUS from './en-US.json'

export const DEFAULT_LOCALE = 'en-US'
export const SUPPORTED_LOCALES = ['en-US', 'en-GB']
export const LOCALE_ALIASES = {
  en: 'en-US',
  'en-uk': 'en-GB',
  'en-gb': 'en-GB',
  'en-us': 'en-US',
}

export const resources = {
  'en-US': { translation: enUS },
  'en-GB': { translation: enGB },
}
