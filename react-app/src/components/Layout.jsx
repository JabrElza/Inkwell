import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { logout } from '../lib/api.js'
import { getConversations } from '../lib/messageRepository.js'
import FlashMessage from './FlashMessage.jsx'

const NAV_LINKS = [
  { to: '/home', label: 'Feed' },
  { to: '/search', label: 'Search' },
  { to: '/messages', label: 'Messages' },
  { to: '/write', label: 'Write' },
  { to: '/profile', label: 'Profile' },
]

export default function Layout() {
  const { loading, guest, username, refresh } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [loggingOut, setLoggingOut] = useState(false)
  const [conversationState, setConversationState] = useState({ username: null, conversations: [] })
  const [conversationErrorState, setConversationErrorState] = useState({ username: null, message: '' })
  const conversations = !guest && conversationState.username === username
    ? conversationState.conversations
    : []
  const conversationError = !guest && conversationErrorState.username === username
    ? conversationErrorState.message
    : ''
  const unreadTotal = conversations.reduce((total, conversation) => total + conversation.unreadCount, 0)
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('inkwell-theme') === 'dark' ? 'dark' : 'light'
    } catch {
      return 'light'
    }
  })

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('inkwell-theme', theme)
    } catch {
      // Browsers can disable local storage; the current page still changes theme.
    }
  }, [theme])

  const refreshConversations = useCallback(async () => {
    try {
      const freshConversations = await getConversations()
      setConversationState({ username, conversations: freshConversations })
      setConversationErrorState({ username, message: '' })
    } catch (error) {
      setConversationState((current) => ({
        username,
        conversations: current.username === username
          ? current.conversations.map((conversation) => ({ ...conversation, unreadCount: 0 }))
          : [],
      }))
      setConversationErrorState({
        username,
        message: error.message || 'Unable to load conversations',
      })
    }
  }, [username])

  useEffect(() => {
    if (guest) return undefined

    let pending = false
    const poll = async () => {
      if (pending) return
      pending = true
      try {
        await refreshConversations()
      } finally {
        pending = false
      }
    }

    poll()
    const timer = setInterval(poll, 5000)
    return () => clearInterval(timer)
  }, [guest, refreshConversations])

  async function handleLogout() {
    if (loggingOut) return

    setLoggingOut(true)
    const resultPromise = logout().catch(() => ({ success: false }))
    const [result] = await Promise.all([
      resultPromise,
      new Promise((resolve) => setTimeout(resolve, 1000)),
    ])
    setLoggingOut(false)

    if (result.success) {
      await refresh()
      navigate('/', { replace: true })
      return
    }

    navigate(location.pathname, { state: { flash: 'Error: could not log you out', flashType: 'error' } })
  }

  return (
    <div className="flex-1 flex flex-col">
      <FlashMessage />
      {!loading && !guest && (
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-border bg-background px-5 py-4 md:px-8">
          <NavLink to="/home" className="font-serif text-xl font-bold" aria-label="Inkwell home">
            inkwell
          </NavLink>
          <nav className="order-3 flex w-full items-center gap-5 overflow-x-auto md:order-none md:w-auto" aria-label="Main navigation">
            {NAV_LINKS.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                aria-label={label === 'Messages' && unreadTotal > 0
                  ? `Messages, ${unreadTotal} unread messages`
                  : undefined}
                className={({ isActive }) =>
                  `text-sm font-medium pb-1.5 border-b-2 transition-colors ${
                    isActive ? 'text-foreground border-primary' : 'text-muted-foreground border-transparent hover:text-foreground'
                  }`
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  {label}
                  {label === 'Messages' && unreadTotal > 0 && (
                    <span
                      aria-hidden="true"
                      className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-none text-white"
                    >
                      {unreadTotal}
                    </span>
                  )}
                </span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="rounded-md border border-border p-2 text-foreground hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {theme === 'light' ? (
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13Z" />
                </svg>
              ) : (
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
                </svg>
              )}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:brightness-95 active:brightness-75 disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Logout
            </button>
          </div>
        </header>
      )}
      <main className="flex-1 flex flex-col">
        <Outlet context={{ conversations, conversationError, refreshConversations }} />
      </main>
      {loggingOut && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" role="presentation">
          <div
            role="status"
            aria-live="polite"
            className="flex min-w-64 flex-col items-center gap-4 rounded-xl bg-background px-8 py-6 text-center shadow-xl"
          >
            <span className="font-medium">Logging you out</span>
            <span
              aria-label="Loading"
              className="aha-spinner h-8 w-8 rounded-full border-4 border-border border-t-primary"
            />
          </div>
        </div>
      )}
    </div>
  )
}
