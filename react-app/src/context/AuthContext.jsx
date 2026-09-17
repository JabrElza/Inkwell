import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './auth-context.js'
import { fetchSession } from '../lib/api.js'

export function AuthProvider({ children }) {
  const [status, setStatus] = useState({ loading: true, guest: true, username: null })

  const refresh = useCallback(() => {
    // treat a failed session check as guest rather than leaving stale/unknown state
    return fetchSession()
      .catch(() => ({ guest: true, username: null }))
      .then((session) => setStatus({ loading: false, ...session }))
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const value = useMemo(() => ({ ...status, refresh }), [status, refresh])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

