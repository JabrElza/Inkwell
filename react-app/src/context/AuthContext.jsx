import { useCallback, useEffect, useMemo, useState } from 'react'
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
  const { pathname } = useLocation()

  const refresh = useCallback(() => {
    // defer to a microtask so this isn't a synchronous setState call when invoked from an effect
    return Promise.resolve()
      .then(() => setStatus((prev) => ({ ...prev, loading: true })))
      // treat a failed session check as guest rather than leaving stale/unknown state
      .then(() => fetchSession().catch(() => ({
        guest: true,
        username: null,
        language: null,
      })))
      .then((session) => setStatus({ loading: false, ...session }))
  }, [])

  // HashRouter navigations don't reload the page, so the cookie/session must be re-checked on every route change
  useEffect(() => {
    refresh()
  }, [pathname, refresh])

  const value = useMemo(() => ({ ...status, refresh }), [status, refresh])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
