import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { DEFAULT_LOCALE, resources } from '../locales/index.js'

export const localeStorageKey = 'inkwell-language'

i18n.use(initReactI18next).init({
  resources,
  lng: DEFAULT_LOCALE,
  fallbackLng: DEFAULT_LOCALE,
  supportedLngs: Object.keys(resources),
  nonExplicitSupportedLngs: false,
  interpolation: {
    escapeValue: false,
  },
  returnNull: false,
})

export default i18n
