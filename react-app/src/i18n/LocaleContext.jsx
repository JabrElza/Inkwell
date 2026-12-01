import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/useAuth.js'
import { setLanguage as persistLanguage } from '../lib/api.js'
import { getBrowserLocale, resolveLocale } from './resolveLocale.js'
import { localeStorageKey } from './index.js'
import { LocaleContext } from './locale-context.js'

function getStoredLocale() {
  try {
    const saved = localStorage.getItem(localeStorageKey)
    return saved ? resolveLocale(saved) : null
  } catch {
    return null
  }
}

function rememberLocale(language) {
  try {
    localStorage.setItem(localeStorageKey, language)
    return true
  } catch {
    return false
  }
}

export function LocaleProvider({ children }) {
  const { loading, guest, language: sessionLanguage, updateSessionLanguage } = useAuth()
  const { i18n } = useTranslation()
  const [browserLanguage] = useState(getBrowserLocale)
  const [language, setCurrentLanguage] = useState(() => getStoredLocale() || browserLanguage)
  const [hasStoredLanguage, setHasStoredLanguage] = useState(() => getStoredLocale() !== null)

  useEffect(() => {
    if (loading) return
    let active = true
    const nextLanguage = guest
      ? getStoredLocale() || browserLanguage
      : resolveLocale(sessionLanguage)
    const remembered = guest ? getStoredLocale() !== null : rememberLocale(nextLanguage)
    Promise.resolve().then(() => {
      if (!active) return
      setHasStoredLanguage(remembered)
      setCurrentLanguage(nextLanguage)
      i18n.changeLanguage(nextLanguage)
      document.documentElement.lang = nextLanguage
    })
    return () => { active = false }
  }, [browserLanguage, guest, i18n, loading, sessionLanguage])

  async function applyGuestLanguage(nextLanguage) {
    const normalized = resolveLocale(nextLanguage)
    setHasStoredLanguage(rememberLocale(normalized))
    setCurrentLanguage(normalized)
    await i18n.changeLanguage(normalized)
    document.documentElement.lang = normalized
  }

  async function setLanguage(nextLanguage) {
    const normalized = resolveLocale(nextLanguage)
    await persistLanguage(normalized)
    updateSessionLanguage(normalized)
    setHasStoredLanguage(rememberLocale(normalized))
    await applyGuestLanguage(normalized)
  }

  return (
    <LocaleContext.Provider
      value={{
        language,
        browserLanguage,
        hasStoredLanguage,
        setLanguage,
        setGuestLanguage: applyGuestLanguage,
      }}
    >
      {children}
    </LocaleContext.Provider>
  )
}
