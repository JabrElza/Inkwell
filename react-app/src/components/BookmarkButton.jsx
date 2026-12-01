
import { useEffect, useState } from 'react'
import {
  bookmarksChangedEvent,
  getBookmarks,
  setBookmark,
} from '../lib/bookmarkRepository.js'
import { useTranslation } from 'react-i18next'

export default function BookmarkButton({ storyId }) {
  const { t } = useTranslation()
  const [bookmarked, setBookmarked] = useState(false)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function refresh() {
      try {
        const stories = await getBookmarks()

        if (active) {
          setBookmarked(
            stories.some(
              (story) => String(story.storyId) === String(storyId)
            )
          )
          setError('')
        }
      } catch {
        if (active) setError(t('bookmarkButton.loadError'))
      } finally {
        if (active) setBusy(false)
      }
    }

    refresh()
    window.addEventListener(bookmarksChangedEvent, refresh)

    return () => {
      active = false
      window.removeEventListener(bookmarksChangedEvent, refresh)
    }
  }, [storyId, t])

  async function toggleBookmark() {
    if (busy || storyId == null) return

    setBusy(true)
    setError('')

    try {
      await setBookmark(storyId, !bookmarked)
      setBookmarked(!bookmarked)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : t('bookmarkButton.updateError')
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={toggleBookmark}
        disabled={busy || storyId == null}
        aria-pressed={bookmarked}
        aria-label={t(bookmarked ? 'bookmarkButton.remove' : 'bookmarkButton.add')}
        title={t(bookmarked ? 'bookmarkButton.remove' : 'bookmarkButton.add')}
        className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
          bookmarked
            ? 'border-primary bg-primary text-primary-foreground'
            : 'border-border bg-card text-foreground hover:bg-muted'
        }`}
      >
        <span aria-hidden="true">{t('bookmarkButton.text')}</span>
        {t(bookmarked ? 'bookmarkButton.bookmarked' : 'bookmarkButton.bookmark')}
      </button>

      {error && (
        <span role="alert" className="text-xs text-destructive">
          {error}
        </span>
      )}
    </span>
  )
}
