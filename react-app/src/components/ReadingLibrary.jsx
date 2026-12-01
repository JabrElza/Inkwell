import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getLibrary, setLibraryVisibility } from '../lib/libraryRepository.js'
import { useTranslation } from 'react-i18next'

function formatCompletedAt(value) {
  if (typeof value !== 'string') return null
  const date = new Date(value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return null
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(date)
}

function VisibilityIcon({ private: isPrivate }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {isPrivate ? (
        <>
          <path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" />
          <path d="M9.9 5.2A10.7 10.7 0 0 1 12 5c5.5 0 9 5 10 7a13.6 13.6 0 0 1-3.1 3.8M6.3 6.3A14.3 14.3 0 0 0 2 12c1 2 4.5 7 10 7a10.7 10.7 0 0 0 4.2-.9" />
        </>
      ) : (
        <>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      )}
    </svg>
  )
}

function LibraryIcon({ type }) {
  if (type === 'achievement') {
    return (
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="8" r="5" />
        <path d="m8.5 12-1 9 4.5-2.5 4.5 2.5-1-9" />
      </svg>
    )
  }

  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
      <path d="M4 18.5A2.5 2.5 0 0 1 6.5 16H20M8 7h8" />
    </svg>
  )
}

export default function ReadingLibrary({ username, isOwnProfile }) {
  const { t } = useTranslation()
  const [library, setLibrary] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [message, setMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const saveRequest = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    getLibrary(isOwnProfile ? undefined : username, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setLibrary(data)
          setLoadError('')
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError(t('readingLibrary.loadError'))
      })
    return () => {
      controller.abort()
      saveRequest.current?.abort()
      saveRequest.current = null
    }
  }, [username, isOwnProfile, reload, t])

  async function changeVisibility(visibility) {
    if (!library || saveRequest.current || library.visibility === visibility) return
    const controller = new AbortController()
    saveRequest.current = controller
    setMessage('')
    setSaveError('')
    setSaving(true)
    try {
      await setLibraryVisibility(visibility, { signal: controller.signal })
      if (!controller.signal.aborted) {
        setLibrary((previous) => previous
          ? { ...previous, visibility }
          : previous)
        setMessage(t('readingLibrary.visibilityUpdated', { visibility: t(`readingLibrary.${visibility}`) }))
      }
    } catch {
      if (!controller.signal.aborted) setSaveError(t('readingLibrary.saveError'))
    } finally {
      if (saveRequest.current === controller) {
        saveRequest.current = null
        if (!controller.signal.aborted) setSaving(false)
      }
    }
  }

  return (
    <section aria-labelledby="library-heading" className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
      <div className="flex flex-col gap-5 p-5 sm:p-6 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <LibraryIcon type="book" />
            </span>
            <div>
              <h2 id="library-heading" className="text-xl font-semibold">
                {isOwnProfile ? t('readingLibrary.myLibrary') : t('readingLibrary.userLibrary', { username })}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{t('readingLibrary.completedReadsAndMilestonesEarnedAlongTheWay')}</p>
            </div>
          </div>
        </div>

        {isOwnProfile && (
          <div className="shrink-0">
            <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">{t('editor.visibility')}</p>
            <div className="inline-flex rounded-xl border border-border bg-background p-1 shadow-sm" role="group" aria-label={t('readingLibrary.libraryVisibility')}>
              {['public', 'private'].map((visibility) => (
                <button
                  key={visibility}
                  type="button"
                  aria-pressed={library?.visibility === visibility}
                  disabled={!library || saving}
                  onClick={() => changeVisibility(visibility)}
                  className={`inline-flex min-w-28 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                    library?.visibility === visibility
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                  }`}
                >
                  <VisibilityIcon private={visibility === 'private'} />
                  {t(`readingLibrary.${visibility}`)}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {(message || saveError) && (
        <div className={`mx-5 mb-5 rounded-xl border px-4 py-3 text-sm sm:mx-6 ${
          saveError
            ? 'border-danger/30 bg-danger-bg text-danger'
            : 'border-success/30 bg-success-bg text-success'
        }`}>
          {message && <p role="status" aria-live="polite" className="font-medium">{message}</p>}
          {saveError && <p role="alert">{saveError}</p>}
        </div>
      )}
      {saving && (
        <p className="mx-5 mb-5 text-sm text-muted-foreground sm:mx-6" role="status" aria-live="polite">{t('readingLibrary.savingLibraryVisibility')}</p>
      )}

      <div className="border-t border-border bg-background/45 p-5 sm:p-6">
        {loadError ? (
          <div className="flex flex-col items-start gap-3 rounded-xl border border-danger/25 bg-danger-bg px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-danger">{t('readingLibrary.libraryUnavailable')}</p>
              <p role="alert" className="mt-0.5 text-sm text-danger">{loadError}</p>
            </div>
            <button type="button" className="shrink-0 rounded-lg border border-danger/30 bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted" onClick={() => { setLoadError(''); setReload((value) => value + 1) }}>{t('readingLibrary.retry')}</button>
          </div>
        ) : !library ? (
          <div className="flex min-h-24 items-center justify-center gap-3 text-sm text-muted-foreground" role="status">
            <span className="aha-spinner h-4 w-4 rounded-full border-2 border-border border-t-primary" aria-hidden="true" />{t('readingLibrary.loadingLibrary')}</div>
        ) : !isOwnProfile && library.visibility === 'private' ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed border-border bg-card/60 px-5 py-8 text-center">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
              <VisibilityIcon private />
            </span>
            <p className="mt-3 font-semibold">{t('readingLibrary.thisUsersLibraryIsPrivate')}</p>
            <p className="mt-1 max-w-sm text-sm text-muted-foreground">{t('readingLibrary.completedBooksAndReadingAchievementsAreHidden')}</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2">
                <span className="text-foreground"><LibraryIcon type="book" /></span>
                <h3 className="text-base font-semibold">{t('readingLibrary.completedBooks')}</h3>
                <span className="ml-auto rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">{library.completedBooks.length}</span>
              </div>
              {library.completedBooks.length ? (
                <ul className="mt-4 space-y-2">
                  {library.completedBooks.map((book, index) => {
                    const storyId = book.storyId ?? book.id
                    const completedAt = formatCompletedAt(book.completedAt)
                    return (
                      <li key={storyId ?? index} className="rounded-lg bg-muted/70 px-3 py-2.5 text-sm">
                        {storyId != null && book.canOpen !== false ? (
                          <Link to={`/story/${encodeURIComponent(storyId)}`} className="font-medium text-foreground underline-offset-4 hover:underline">
                            {book.title}
                          </Link>
                        ) : <span className="font-medium">{book.title}</span>}
                        {book.author && <span className="mt-0.5 block text-xs text-muted-foreground">{t('collaboratingStories.by')}{book.author}</span>}
                        {completedAt && (
                          <span className="mt-0.5 block text-xs text-muted-foreground">{t('readingLibrary.completed')}{completedAt}
                          </span>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center">
                  <p className="text-sm font-medium">{t('readingLibrary.noCompletedBooksYet')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t('readingLibrary.finishedStoriesWillAppearHere')}</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border bg-background p-4">
              <div className="flex items-center gap-2">
                <span className="text-foreground"><LibraryIcon type="achievement" /></span>
                <h3 className="text-base font-semibold">{t('readingLibrary.readingAchievements')}</h3>
                <span className="ml-auto rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">{library.achievements.length}</span>
              </div>
              {library.achievements.length ? (
                <ul className="mt-4 flex flex-wrap gap-2">
                  {library.achievements.map((achievement, index) => (
                    <li key={achievement.id ?? index} className="rounded-full border border-border bg-surface-purple px-3 py-1.5 text-sm font-medium">
                      {achievement.name}
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="mt-4 rounded-lg border border-dashed border-border px-4 py-6 text-center">
                  <p className="text-sm font-medium">{t('readingLibrary.noReadingAchievementsYet')}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{t('readingLibrary.keepReadingToUnlockYourMilestones')}</p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
