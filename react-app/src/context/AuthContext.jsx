import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AuthContext } from './auth-context.js'
import { fetchSession } from '../lib/api.js'

export function AuthProvider({ children }) {
  const [status, setStatus] = useState({
    loading: true,
    guest: true,
    username: null,
    language: null,
  })
  const requestId = useRef(0)
  const languageRevision = useRef(0)
  const { pathname } = useLocation()

  const refresh = useCallback(() => {
    const currentRequest = ++requestId.current
    const currentLanguageRevision = languageRevision.current
    // defer to a microtask so this isn't a synchronous setState call when invoked from an effect
    return Promise.resolve()
      .then(() => {
        if (currentRequest === requestId.current) {
          setStatus((prev) => ({ ...prev, loading: true }))
        }
      })
      // treat a failed session check as guest rather than leaving stale/unknown state
      .then(() => fetchSession().catch(() => ({
        guest: true,
        username: null,
        language: null,
      })))
      .then((session) => {
        if (currentRequest !== requestId.current) return
        // A session request started before a language save may contain the old preference.
        setStatus((prev) => ({
          loading: false,
          ...session,
          language: currentLanguageRevision !== languageRevision.current
            && !session.guest && !prev.guest && session.username === prev.username
            ? prev.language
            : session.language,
        }))
      })
  }, [])

  const updateSessionLanguage = useCallback((language) => {
    languageRevision.current += 1
    setStatus((prev) => (prev.guest ? prev : { ...prev, language }))
  }, [])

  // HashRouter navigations don't reload the page, so the cookie/session must be re-checked on every route change
  useEffect(() => {
    refresh()
  }, [pathname, refresh])

  const value = useMemo(
    () => ({ ...status, refresh, updateSessionLanguage }),
    [status, refresh, updateSessionLanguage],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
