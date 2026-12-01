import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useLocale } from '../i18n/useLocale.js'
import { LANGUAGE_OPTIONS } from '../locales/index.js'

const languageSuggestionDismissedKey = 'inkwell-language-suggestion-dismissed'

function wasLanguageSuggestionDismissed() {
  try {
    return sessionStorage.getItem(languageSuggestionDismissedKey) === 'true'
  } catch {
    return false
  }
}

const STATS = [
  { value: '142K+', labelKey: 'landing.stats.stories' },
  { value: '38K', labelKey: 'landing.stats.authors' },
  { value: '890K+', labelKey: 'landing.stats.reviews' },
  { value: '97%', labelKey: 'landing.stats.improved' },
]

const FEATURES = [
  {
    titleKey: 'landing.features.writeTitle',
    descriptionKey: 'landing.features.writeBody',
  },
  {
    titleKey: 'landing.features.discoverTitle',
    descriptionKey: 'landing.features.discoverBody',
  },
  {
    titleKey: 'landing.features.helpTitle',
    descriptionKey: 'landing.features.helpBody',
  },
  {
    titleKey: 'landing.features.collaborateTitle',
    descriptionKey: 'landing.features.collaborateBody',
  },
]

export default function Landing() {
  const { t, i18n } = useTranslation()
  const { language, browserLanguage, hasStoredLanguage, setGuestLanguage } = useLocale()
  const [suggestionDismissed, setSuggestionDismissed] = useState(wasLanguageSuggestionDismissed)
  const showLanguageSuggestion =
    hasStoredLanguage && language !== browserLanguage && !suggestionDismissed
  const browserLanguageLabel =
    LANGUAGE_OPTIONS.find(({ value }) => value === browserLanguage)?.label || browserLanguage

  async function acceptBrowserLanguage() {
    await setGuestLanguage(browserLanguage)
    setSuggestionDismissed(true)
  }

  function dismissLanguageSuggestion() {
    try {
      sessionStorage.setItem(languageSuggestionDismissedKey, 'true')
    } catch {
      // The suggestion can still be dismissed for the current render.
    }
    setSuggestionDismissed(true)
  }

  return (
    <div className="flex-1 flex flex-col bg-background">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border bg-background/95 px-6 py-4 sm:px-8">
        <span className="font-serif text-xl font-bold tracking-tight">inkwell</span>
        <div className="flex flex-wrap items-center justify-end gap-2.5">
          <Link to="/about" className="px-2 py-2.5 text-sm font-semibold text-foreground hover:underline">{t('landing.about')}</Link>
          <Link to="/terms" state={{ from: '/' }} className="px-2 py-2.5 text-sm font-semibold text-foreground hover:underline">{t('landing.terms')}</Link>
          <Link to="/privacy" state={{ from: '/' }} className="px-2 py-2.5 text-sm font-semibold text-foreground hover:underline">{t('landing.privacy')}</Link>
          <Link
            to="/sign-in"
            className="inline-flex items-center justify-center rounded-lg border border-border px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t('landing.signIn')}
          </Link>
          <Link
            to="/sign-up"
            className="inline-flex items-center justify-center rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:brightness-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t('landing.createAccount')}
          </Link>
        </div>
      </header>
      {showLanguageSuggestion && (
        <div
          className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 border-b border-border bg-surface-yellow px-5 py-2.5 text-sm text-foreground"
          role="status"
          aria-live="polite"
        >
          <span>
            {i18n.t('landing.languageSuggestion', {
              lng: browserLanguage,
              language: browserLanguageLabel,
            })}
          </span>
          <button
            type="button"
            onClick={acceptBrowserLanguage}
            className="rounded-md bg-foreground px-3 py-1 font-semibold text-background hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {i18n.t('common.yes', { lng: browserLanguage })}
          </button>
          <button
            type="button"
            onClick={dismissLanguageSuggestion}
            className="rounded-md px-2 py-1 font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {i18n.t('common.no', { lng: browserLanguage })}
          </button>
        </div>
      )}

      <section className="flex flex-col items-center gap-6 text-center px-6 py-20 bg-surface-purple">
        <div className="inline-flex rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground">
          {t('landing.tagline')}
        </div>
        <h1 className="max-w-2xl text-5xl leading-tight">{t('landing.heroTitle')}</h1>
        <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">
          {t('landing.heroBody')}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/sign-up"
            className="rounded-lg bg-foreground px-8 py-3.5 text-base font-semibold text-background transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t('landing.createAccount')}
          </Link>
          <Link
            to="/sign-in"
            className="rounded-lg border border-foreground px-8 py-3.5 text-base font-medium text-foreground transition-colors hover:bg-background/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
          >
            {t('landing.signIn')}
          </Link>
        </div>
        <p className="text-xs text-muted-foreground">{t('landing.freeMessage')}</p>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-8 max-w-4xl mx-auto w-full text-center px-6 py-10 bg-surface-yellow border-b border-border">
        {STATS.map(({ value, labelKey }) => (
          <div key={labelKey}>
            <div className="font-serif text-3xl font-bold">{value}</div>
            <div className="text-xs mt-1 text-muted-foreground">{t(labelKey)}</div>
          </div>
        ))}
      </section>

      <section className="flex flex-col items-center gap-10 px-6 py-16 bg-surface-purple">
        <h2 className="text-3xl font-semibold text-center">{t('landing.featuresTitle')}</h2>
        <div className="grid sm:grid-cols-2 gap-4 max-w-4xl w-full">
          {FEATURES.map(({ titleKey, descriptionKey }) => (
            <div key={titleKey} className="space-y-2.5 rounded-xl border border-border bg-background p-6 text-left">
              <h3 className="font-semibold">{t(titleKey)}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{t(descriptionKey)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col items-center gap-5 text-center px-6 py-20 bg-surface-yellow">
        <h2 className="text-4xl font-semibold">{t('landing.readyTitle')}</h2>
        <p className="max-w-md text-muted-foreground">
          {t('landing.readyBody')}
        </p>
        <Link
          to="/sign-up"
          className="rounded-lg bg-foreground px-8 py-3.5 text-base font-semibold text-background transition-colors hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
        >
          {t('landing.createFreeAccount')}
        </Link>
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-4 px-8 py-8 border-t border-border">
        <span className="font-serif text-lg font-bold">inkwell</span>
        <nav className="flex gap-5 text-sm">
          <Link to="/about" className="text-muted-foreground hover:underline">{t('navigation.about')}</Link>
          <Link to="/sign-in" className="text-muted-foreground hover:underline">{t('landing.signIn')}</Link>
          <Link to="/sign-up" className="text-muted-foreground hover:underline">{t('landing.createAccount')}</Link>
        </nav>
        <p className="text-xs text-muted-foreground">{t('landing.2026Inkwell')}</p>
      </footer>
    </div>
  )
}

