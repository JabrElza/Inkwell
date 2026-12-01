import { useLayoutEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useTranslation } from 'react-i18next'

export function LegalSection({ title, children }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-serif text-xl font-semibold text-foreground">{title}</h2>
      <div className="flex flex-col gap-3 text-sm leading-relaxed text-muted-foreground">{children}</div>
    </section>
  )
}

function returnPageLabel(to, t) {
  const path = to.split(/[?#]/, 1)[0]
  const labels = {
    '/': t('common.home'),
    '/home': t('navigation.feed'),
    '/following': t('navigation.following'),
    '/search': t('navigation.search'),
    '/messages': t('navigation.messages'),
    '/write': t('navigation.write'),
    '/profile': t('navigation.profile'),
    '/sign-up': t('landing.createAccount'),
    '/about': t('navigation.about'),
  }
  if (labels[path]) return labels[path]
  if (path.startsWith('/profile/')) return t('navigation.profile')
  if (path.startsWith('/story/')) return t('legalPage.story')
  if (path.startsWith('/editor')) return t('editor.storyEditor')
  return t('legalPage.previousPage')
}

export default function LegalPage({ title, subtitle, heroClassName, intro, otherPage, children }) {
  const { t } = useTranslation()
  const { loading, guest } = useAuth()
  const { pathname, state } = useLocation()
  const homeTo = guest ? '/' : '/home'
  const from = state?.from
  const validFrom = typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && !/^\/(terms|privacy)(\/|$|\?)/.test(from)
  const backTo = validFrom ? from : homeTo
  const backLabel = returnPageLabel(backTo, t)

  useLayoutEffect(() => {
    // HashRouter keeps the document mounted between legal pages.
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [pathname])

  return (
    <div className="flex-1 bg-background">
      {!loading && guest && (
        <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/95 px-6 py-4 backdrop-blur-sm md:px-12">
          <Link to="/" className="font-serif text-xl font-bold tracking-tight text-foreground" aria-label={t('navigation.home')}>
            inkwell
          </Link>
          <nav aria-label={t('legalPage.account')} className="flex items-center gap-2">
            <Link
              to="/sign-in"
              className="rounded-xl border-[1.5px] border-border px-4 py-2 text-sm font-medium text-foreground hover:opacity-80"
            >{t('landing.signIn')}</Link>
            <Link
              to="/sign-up"
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >{t('landing.createAccount')}</Link>
          </nav>
        </header>
      )}

      <div className={`relative overflow-hidden px-6 py-12 md:px-12 ${heroClassName}`}>
        <div className="relative z-10 mx-auto flex max-w-2xl flex-col items-start gap-2 md:px-6">
          {!loading && (
            <Link
              to={backTo}
              className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:underline"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>{t('storyView.backTo')}{backLabel}
            </Link>
          )}
          <h1 className="font-serif text-4xl font-semibold text-foreground">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        <div className="pointer-events-none absolute -bottom-12 -right-12 h-48 w-48 rounded-full bg-primary opacity-20" />
      </div>

      <main className="mx-auto flex max-w-2xl flex-col gap-10 px-6 py-16">
        <p className="text-sm leading-relaxed text-muted-foreground">{intro}</p>

        {children}

        <div className="flex flex-wrap gap-3 pt-4">
          <Link
            to={backTo}
            className="rounded-xl border-[1.5px] border-border px-6 py-2.5 text-sm font-medium text-foreground hover:opacity-80"
          >{t('legalPage.backTo')}{backLabel}
          </Link>
          <Link
            to={otherPage.to}
            state={{ from: backTo }}
            className="rounded-xl border border-border bg-card px-6 py-2.5 text-sm font-medium text-foreground hover:opacity-80"
          >
            {otherPage.label} &rarr;
          </Link>
        </div>
      </main>

      <footer className="border-t border-border px-6 py-8 md:px-12">
        <nav
          aria-label={t('legalPage.footer')}
          className="mx-auto flex max-w-2xl flex-wrap items-center justify-center gap-5 text-sm text-muted-foreground"
        >
          <Link to={homeTo} className="hover:underline">{guest ? t('common.home') : t('navigation.feed')}</Link>
          <Link to="/about" className="hover:underline">{t('navigation.about')}</Link>
          <Link to={otherPage.to} state={{ from: backTo }} className="hover:underline">{otherPage.label}</Link>
        </nav>
      </footer>
    </div>
  )
}
