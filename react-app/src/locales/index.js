import deDE from './de-DE.json'
import enGB from './en-GB.json'
import enUS from './en-US.json'
import frFR from './fr-FR.json'
import ptBR from './pt-BR.json'
import ptPT from './pt-PT.json'

export const DEFAULT_LOCALE = 'en-US'
export const SUPPORTED_LOCALES = [
  'en-US',
  'en-GB',
  'de-DE',
  'fr-FR',
  'pt-BR',
  'pt-PT',
]
export const LANGUAGE_OPTIONS = [
  { value: 'en-US', label: 'English (United States)' },
  { value: 'en-GB', label: 'English (United Kingdom)' },
  { value: 'de-DE', label: 'Deutsch (Deutschland)' },
  { value: 'fr-FR', label: 'Français (France)' },
  { value: 'pt-BR', label: 'Português (Brasil)' },
  { value: 'pt-PT', label: 'Português (Portugal)' },
]
export const LOCALE_ALIASES = {
  en: 'en-US',
  'en-uk': 'en-GB',
  'en-gb': 'en-GB',
  'en-us': 'en-US',
  de: 'de-DE',
  'de-de': 'de-DE',
  fr: 'fr-FR',
  'fr-fr': 'fr-FR',
  pt: 'pt-BR',
  'pt-br': 'pt-BR',
  'pt-pt': 'pt-PT',
}

export const resources = {
  'en-US': { translation: enUS },
  'en-GB': { translation: enGB },
  'de-DE': { translation: deDE },
  'fr-FR': { translation: frFR },
  'pt-BR': { translation: ptBR },
  'pt-PT': { translation: ptPT },
}
