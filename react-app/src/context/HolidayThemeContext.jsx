import { useEffect, useState } from 'react'
import { useAuth } from './useAuth.js'
import { resolveHolidayTheme, themeDate, themeRequest } from '../lib/holidayTheme.js'

import { HolidayThemeContext } from './holiday-theme-context.js'

export function HolidayThemeProvider({ children }) {
  const { guest, username } = useAuth()
  const account = guest ? null : username
  const [state, setState] = useState(null)
  const [retry, setRetry] = useState(0)
  const [previousAccount, setPreviousAccount] = useState(account)
  if (previousAccount !== account) {
    setPreviousAccount(account)
    setState(null)
  }
  const current = state?.account === account && state?.retry === retry ? state : null
  const preference = current?.preference ?? 'auto'
  const status = current?.status ?? (account ? 'loading' : 'ready')
  const error = current?.error ?? ''

  useEffect(() => {
    if (!account) return
    const controller = new AbortController()
    themeRequest(undefined, controller.signal).then(value => {
      if (!controller.signal.aborted) setState({ account, retry, preference: value, status: 'ready', error: '' })
    }).catch(() => {
      if (!controller.signal.aborted) setState({ account, retry, preference: 'auto', status: 'error', error: 'Unable to load website theme.' })
    })
    return () => controller.abort()
  }, [account, retry])

  useEffect(() => {
    const apply = () => { document.documentElement.dataset.holidayTheme = account ? resolveHolidayTheme(preference, themeDate()) : 'default' }
    apply()
    const timer = window.setInterval(apply, 60000)
    return () => { window.clearInterval(timer); delete document.documentElement.dataset.holidayTheme }
  }, [account, preference])

  async function save(value) {
    if (!account || status !== 'ready') return
    setState({ account, retry, preference, status: 'saving', error: '' })
    try {
      const saved = await themeRequest(value)
      setState(previous => previous?.account === account && previous?.retry === retry ? { ...previous, preference: saved, status: 'ready' } : previous)
    } catch {
      setState(previous => previous?.account === account && previous?.retry === retry ? { ...previous, status: 'ready', error: 'Unable to save website theme. Please try again.' } : previous)
    }
  }
  function reload() { setRetry(value => value + 1) }
  return <HolidayThemeContext.Provider value={{ preference, status, error, save, reload }}>{children}</HolidayThemeContext.Provider>
}

