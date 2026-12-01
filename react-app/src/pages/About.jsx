import { useLayoutEffect } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { useTranslation } from 'react-i18next'

export default function About() {
  const { t } = useTranslation()
  const { loading, guest } = useAuth()

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  }, [])

  return (
    <div className="flex-1 bg-background">
      {!loading && guest && (
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-6 py-4 sm:px-8">
          <Link to="/" className="font-serif text-xl font-bold tracking-tight" aria-label={t('navigation.home')}>inkwell</Link>
          <nav aria-label={t('about.aboutPageNavigation')} className="flex flex-wrap items-center gap-4 text-sm font-semibold">
            <Link to="/" className="hover:underline">{t('about.backToHome')}</Link>
            <Link to="/sign-in" className="hover:underline">{t('landing.signIn')}</Link>
            <Link to="/sign-up" className="rounded-lg bg-primary px-4 py-2.5 text-primary-foreground hover:brightness-95">{t('landing.createAccount')}</Link>
          </nav>
        </header>
      )}

      <main>
        <section className="border-b border-border bg-surface-purple px-6 py-16 sm:py-20">
          <div className="mx-auto max-w-4xl">
            {!loading && !guest && (
              <Link to="/home" className="mb-6 inline-flex text-sm font-semibold hover:underline">{t('about.backToFeed')}</Link>
            )}
            <h1 className="text-4xl sm:text-5xl">{t('about.aboutInkwell')}</h1>
            <p className="mt-6 max-w-2xl text-lg leading-relaxed">{t('about.weBuiltInkwellBecauseWeBelieveGreatStories')}</p>
          </div>
        </section>

        <div className="mx-auto max-w-4xl space-y-14 px-6 py-14 sm:py-20">
          <section aria-labelledby="mission-heading">
            <h2 id="mission-heading" className="text-3xl">{t('about.ourMission')}</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{t('about.inkwellGivesAuthorsAPlaceToWriteAnd')}</p>
          </section>

          <section aria-labelledby="authors-heading">
            <h2 id="authors-heading" className="text-3xl">{t('about.authorsHelpingAuthors')}</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{t('about.authorsCanReadEachOthersWorkAndLeave')}</p>
          </section>

          <section aria-labelledby="audience-heading">
            <h2 id="audience-heading" className="text-3xl">{t('about.whoInkwellIsFor')}</h2>
            <p className="mt-4 max-w-2xl leading-relaxed text-muted-foreground">{t('about.youCanComeHereToWriteYourFirst')}</p>
          </section>

          {!loading && guest && (
            <section aria-labelledby="join-heading" className="border-t border-border pt-10">
              <h2 id="join-heading" className="text-3xl">{t('about.readyToJoin')}</h2>
              <p className="mt-4 text-muted-foreground">{t('about.startWritingReadingAndConnectingWithOtherAuthors')}</p>
              <Link to="/sign-up" className="mt-6 inline-flex rounded-lg bg-primary px-5 py-3 font-semibold text-primary-foreground hover:brightness-95">{t('landing.createAccount')}</Link>
            </section>
          )}
        </div>
      </main>
    </div>
  )
}
