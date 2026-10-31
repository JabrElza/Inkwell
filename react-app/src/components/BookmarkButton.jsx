
import { useEffect, useState } from 'react'

const STORAGE_KEY = 'inkwell-bookmarks-preview'

function readBookmarks() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(saved) ? saved.map(String) : []
  } catch {
    return []
  }
}

export default function BookmarkButton({ storyId }) {
  const [bookmarked, setBookmarked] = useState(false)

  useEffect(() => {
    const update = () => {
      setBookmarked(readBookmarks().includes(String(storyId)))
    }

    update()
    window.addEventListener('inkwell-bookmarks-changed', update)
    window.addEventListener('storage', update)

    return () => {
      window.removeEventListener('inkwell-bookmarks-changed', update)
      window.removeEventListener('storage', update)
    }
  }, [storyId])

  function toggleBookmark() {
    if (storyId == null) return

    const id = String(storyId)
    const bookmarks = readBookmarks()

    const updated = bookmarks.includes(id)
      ? bookmarks.filter((item) => item !== id)
      : [...bookmarks, id]

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated))
      setBookmarked(updated.includes(id))
      window.dispatchEvent(new Event('inkwell-bookmarks-changed'))
    } catch {
      // Browser storage may be unavailable.
    }
  }

  return (
    <button
      type="button"
      onClick={toggleBookmark}
      disabled={storyId == null}
      aria-pressed={bookmarked}
      aria-label={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
      title={bookmarked ? 'Remove bookmark' : 'Bookmark story'}
      className={`inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-60 ${
        bookmarked
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-border bg-card text-foreground hover:bg-muted'
      }`}
    >
      <span aria-hidden="true">{bookmarked ? '🔖' : '🔖'}</span>
      {bookmarked ? 'Bookmarked' : 'Bookmark'}
    </button>
  )
}
