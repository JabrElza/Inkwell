import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { getLibrary, setLibraryVisibility } from '../lib/libraryRepository.js'

function emptyLibrary(visibility = 'public') {
  return { visibility, completedBooks: [], achievements: [] }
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

export default function ReadingLibrary({ username, isOwnProfile }) {
  const [library, setLibrary] = useState(() => isOwnProfile ? emptyLibrary() : null)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [message, setMessage] = useState('')
  const [saveError, setSaveError] = useState('')
  const saveRequest = useRef(null)
  const visibilityChangedLocally = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    getLibrary(isOwnProfile ? undefined : username, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) {
          setLibrary((current) => visibilityChangedLocally.current && current
            ? { ...data, visibility: current.visibility }
            : data)
          setLoadError('')
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadError('Unable to load the library. Please try again.')
      })
    return () => {
      controller.abort()
      saveRequest.current?.abort()
      saveRequest.current = null
    }
  }, [username, isOwnProfile, reload])

  async function changeVisibility(visibility) {
    if (!library || library.visibility === visibility) return
    visibilityChangedLocally.current = true
    saveRequest.current?.abort()
    const controller = new AbortController()
    saveRequest.current = controller
    setMessage('')
    setSaveError('')
    setLibrary((previous) => ({ ...previous, visibility }))
    try {
      await setLibraryVisibility(visibility, { signal: controller.signal })
      if (!controller.signal.aborted) {
        setMessage(`Your library is now ${visibility}.`)
      }
    } catch {
      if (!controller.signal.aborted) setSaveError('Unable to update library visibility. Please try again.')
    } finally {
      if (saveRequest.current === controller) {
        saveRequest.current = null
      }
    }
  }

  return (
    <section aria-labelledby="library-heading" className="space-y-4 rounded-xl border border-border bg-card p-4">
      <h2 id="library-heading" className="text-lg font-semibold">My Library</h2>
      {isOwnProfile && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold">Visibility</h3>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Library visibility">
            {['public', 'private'].map((visibility) => (
              <button
                key={visibility}
                type="button"
                aria-pressed={library?.visibility === visibility}
                disabled={!library}
                onClick={() => changeVisibility(visibility)}
                className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${
                  library?.visibility === visibility
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border hover:bg-secondary'
                }`}
              >
                <VisibilityIcon private={visibility === 'private'} />
                {visibility === 'public' ? 'Public' : 'Private'}
              </button>
            ))}
          </div>
          <p role="status" aria-live="polite" className="text-sm">{message}</p>
          {saveError && <p role="alert" className="text-sm text-destructive">{saveError}</p>}
        </div>
      )}
      {loadError ? (
        <div className="space-y-2">
          <p role="alert" className="text-sm text-destructive">{loadError}</p>
          <button type="button" className="rounded-xl border border-border px-4 py-2 text-sm font-semibold" onClick={() => { setLoadError(''); setReload((value) => value + 1) }}>
            Retry
          </button>
        </div>
      ) : !library ? (
        <p role="status" className="text-sm text-muted-foreground">Loading library…</p>
      ) : !isOwnProfile && library.visibility === 'private' ? (
        <p className="text-sm">This user's Library is private</p>
      ) : (
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold">Completed Books</h3>
            {library.completedBooks.length ? (
              <ul className="mt-2 space-y-1">
                {library.completedBooks.map((book, index) => {
                  const storyId = book.storyId ?? book.id
                  return (
                    <li key={storyId ?? index} className="text-sm">
                      {storyId != null ? (
                        <Link to={`/story/${encodeURIComponent(storyId)}`} className="font-medium text-primary underline-offset-4 hover:underline">
                          {book.title}
                        </Link>
                      ) : book.title}
                    </li>
                  )
                })}
              </ul>
            ) : <p className="mt-2 text-sm text-muted-foreground">No completed books yet.</p>}
          </div>
          <div>
            <h3 className="text-sm font-semibold">Reading Achievements</h3>
            {library.achievements.length ? (
              <ul className="mt-2 space-y-1">
                {library.achievements.map((achievement, index) => <li key={achievement.id ?? index} className="text-sm">{achievement.name}</li>)}
              </ul>
            ) : <p className="mt-2 text-sm text-muted-foreground">No reading achievements yet.</p>}
          </div>
        </div>
      )}
    </section>
  )
}
