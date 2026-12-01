import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { logout } from '../lib/api.js'
import useConversations from '../hooks/useConversations.js'
import FlashMessage from './FlashMessage.jsx'
import UnreadBadge from './UnreadBadge.jsx'
import { useTranslation } from 'react-i18next'

const NAV_LINKS = [
  { to: '/home', labelKey: 'navigation.feed' },
  { to: '/following', labelKey: 'navigation.following' },
  { to: '/search', labelKey: 'navigation.search' },
  { to: '/messages', labelKey: 'navigation.messages' },
  { to: '/write', labelKey: 'navigation.write' },
  { to: '/profile', labelKey: 'navigation.profile' },
]

export default function Layout() {
  const { loading, guest, refresh } = useAuth()
  const { conversations, unreadTotal, refreshConversations, conversationError } = useConversations()
  const location = useLocation()
  const navigate = useNavigate()
  const { t } = useTranslation()
  const [loggingOut, setLoggingOut] = useState(false)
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

    navigate(location.pathname, { state: { flash: t('navigation.logoutError'), flashType: 'error' } })
  }

  return (
    <div className="flex-1 flex flex-col">
      <FlashMessage />
      {!loading && !guest && (
        <header className="sticky top-0 z-20 flex flex-wrap items-center gap-x-8 gap-y-3 border-b border-border bg-background px-5 py-4 md:px-8">
          <NavLink to="/home" className="font-serif text-xl font-bold" aria-label={t('navigation.home')}>
            inkwell
          </NavLink>
          <nav className="order-3 flex w-full items-center gap-5 overflow-x-auto md:order-none md:w-auto" aria-label={t('navigation.main')}>
            {NAV_LINKS.map(({ to, labelKey }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `shrink-0 whitespace-nowrap text-sm font-medium pb-1.5 border-b-2 transition-colors ${
                    isActive ? 'text-foreground border-primary' : 'text-muted-foreground border-transparent hover:text-foreground'
                  }`
                }
              >
                <span className="inline-flex items-center gap-1.5">
                  {t(labelKey)}
                  {to === '/messages' && <UnreadBadge count={unreadTotal} />}
                </span>
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setTheme((current) => current === 'light' ? 'dark' : 'light')}
              aria-label={t(theme === 'light' ? 'navigation.darkMode' : 'navigation.lightMode')}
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
              {t('navigation.logout')}
            </button>
          </div>
        </header>
      )}
      <main className="flex-1 flex flex-col">
        <Outlet context={{ conversations, conversationError, refreshConversations }} />
      </main>
      {!loading && !guest && !['/terms', '/privacy'].includes(location.pathname) && (
        <footer className="border-t border-border px-5 py-5 text-sm text-muted-foreground md:px-8">
          <nav aria-label={t('layout.siteInformation')} className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <Link to="/about" className="hover:text-foreground hover:underline">{t('navigation.about')}</Link>
            <Link to="/terms" state={{ from: `${location.pathname}${location.search}${location.hash}` }} className="hover:text-foreground hover:underline">{t('navigation.terms')}</Link>
            <Link to="/privacy" state={{ from: `${location.pathname}${location.search}${location.hash}` }} className="hover:text-foreground hover:underline">{t('navigation.privacy')}</Link>
          </nav>
        </footer>
      )}
      {loggingOut && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" role="presentation">
          <div
            role="status"
            aria-live="polite"
            className="flex min-w-64 flex-col items-center gap-4 rounded-xl bg-background px-8 py-6 text-center shadow-xl"
          >
            <span className="font-medium">{t('navigation.loggingOut')}</span>
            <span
              aria-label={t('common.loading')}
              className="aha-spinner h-8 w-8 rounded-full border-4 border-border border-t-primary"
            />
          </div>
        </div>
      )}
    </div>
  )
}
