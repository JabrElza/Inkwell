import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/useAuth.js'
import { setLanguage as persistLanguage } from '../lib/api.js'
import { getBrowserLocale, resolveLocale } from './resolveLocale.js'
import { localeStorageKey } from './index.js'
import { LocaleContext } from './locale-context.js'

function getGuestLocale() {
  try {
    const saved = localStorage.getItem(localeStorageKey)
    return saved ? resolveLocale(saved) : getBrowserLocale()
  } catch {
    return getBrowserLocale()
  }
}

export function LocaleProvider({ children }) {
  const { loading, guest, language: sessionLanguage, updateSessionLanguage } = useAuth()
  const { i18n } = useTranslation()
  const [language, setCurrentLanguage] = useState(getGuestLocale)

  useEffect(() => {
    if (loading) return
    let active = true
    const nextLanguage = guest ? getGuestLocale() : resolveLocale(sessionLanguage)
    Promise.resolve().then(() => {
      if (!active) return
      setCurrentLanguage(nextLanguage)
      i18n.changeLanguage(nextLanguage)
      document.documentElement.lang = nextLanguage
    })
    return () => { active = false }
  }, [guest, i18n, loading, sessionLanguage])

  async function setLanguage(nextLanguage) {
    const normalized = resolveLocale(nextLanguage)
    await persistLanguage(normalized)
    updateSessionLanguage(normalized)
    setCurrentLanguage(normalized)
    await i18n.changeLanguage(normalized)
    document.documentElement.lang = normalized
    try {
      localStorage.setItem(localeStorageKey, normalized)
    } catch {
      // Storage can be unavailable without preventing this session from changing language.
    }
  }

  return (
    <LocaleContext.Provider value={{ language, setLanguage }}>
      {children}
    </LocaleContext.Provider>
  )
}
