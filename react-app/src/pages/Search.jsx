import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { searchStories } from '../lib/storyRepository.js'
import { requiredTagOptions, storyGenres } from '../lib/tagRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import BookmarkButton from '../components/BookmarkButton.jsx'


// Uses the same full-width results layout as story search.
const USER_SEARCH_ENDPOINT = './backend/SearchUsers.php'

function UserSearch() {
  const [username, setUsername] = useState('')
  const [users, setUsers] = useState([])
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const requestId = useRef(0)
  const controller = useRef(null)
  const debounceTimer = useRef(null)

  useEffect(() => {
    const query = username.trim()
    if (query) {
      debounceTimer.current = setTimeout(() => runUserSearch(query), 250)
    }
    return () => {
      clearTimeout(debounceTimer.current)
      requestId.current += 1
      controller.current?.abort()
    }
  }, [username])

  function changeUsername(event) {
    const value = event.target.value
    requestId.current += 1
    controller.current?.abort()
    clearTimeout(debounceTimer.current)
    setUsername(value)
    setUsers([])
    setError('')
    setStatus(value.trim() ? 'loading' : 'idle')
  }

  async function runUserSearch(query) {
    const currentRequest = ++requestId.current
    controller.current?.abort()
    controller.current = null
    setUsers([])
    setError('')

    if (!query || [...query].length > 100) {
      setError(!query ? 'Enter a username.' : 'Search text must be 100 characters or fewer')
      setStatus('error')
      return
    }

    const activeController = new AbortController()
    controller.current = activeController
    setStatus('loading')

    try {
      const url = new URL(USER_SEARCH_ENDPOINT, document.baseURI)
      url.searchParams.set('query', query)
      const response = await fetch(url.href, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: activeController.signal,
      })
      const data = await response.json()
      if (currentRequest !== requestId.current) return

      if (!response.ok || data?.success === false) {
        setError(typeof data?.error === 'string' && data.error.trim()
          ? data.error
          : 'Could not search users.')
        setStatus('error')
        return
      }

      if (data?.success !== true || !Array.isArray(data.users) || data.users.some(user =>
        typeof user?.username !== 'string' || !user.username.trim()
      )) {
        throw new Error('Could not search users.')
      }

      setUsers(data.users)
      setStatus('ready')
    } catch {
      if (currentRequest !== requestId.current || activeController.signal.aborted) return
      setError('Could not search users.')
      setStatus('error')
    } finally {
      if (currentRequest === requestId.current) controller.current = null
    }
  }

  function submitUserSearch(event) {
    event.preventDefault()
    clearTimeout(debounceTimer.current)
    runUserSearch(username.trim())
  }

  return (
    <section aria-label="Search users">
      <form onSubmit={submitUserSearch} className="mt-5 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_auto]">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Username
          <input
            value={username}
            onChange={changeUsername}
            placeholder="Search users"
            maxLength={100}
            aria-invalid={status === 'error' ? true : undefined}
            aria-describedby={status === 'error' ? 'user-search-error' : undefined}
            className="min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm outline-primary"
          />
        </label>
        <button type="submit" className="self-end rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85">
          Search users
        </button>
      </form>

      <h2 className="mt-5 text-lg">Results</h2>
      {status === 'idle' && <p className="mt-5 text-sm text-muted-foreground">Enter a username to search for users.</p>}
      {status === 'loading' && <p className="mt-5 text-sm text-muted-foreground" role="status">Searching…</p>}
      {status === 'error' && <p id="user-search-error" className="mt-5 text-sm text-danger" role="alert">{error}</p>}
      {status === 'ready' && users.length === 0 && <p className="mt-5 text-sm text-muted-foreground" role="status">No users found.</p>}
      {status === 'ready' && users.length > 0 && (
        <ul className="mt-4 space-y-3" aria-label="User search results" aria-live="polite">
          {users.map(user => (
            <li key={user.username}>
              <Link
                to={`/profile/${encodeURIComponent(user.username)}`}
                className="block break-words rounded-xl border border-border bg-card p-4 font-medium hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {user.username}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

export default function Search() {
  const [searchMode, setSearchMode] = useState('stories')
  const [term, setTerm] = useState('')
  const [tagIds, setTagIds] = useState([])
  const [sortOrder, setSortOrder] = useState('genre-asc')
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    searchStories()
      .then((loaded) => { if (active) { setStories(loaded); setStatus('ready') } })
      .catch(() => { if (active) { setError('Could not load stories.'); setStatus('error') } })
    return () => { active = false }
  }, [])

  const visibleStories = useMemo(() => {
    const needle = term.trim().toLocaleLowerCase()
    return stories
      .filter((story) => !needle || `${story.storyTitle ?? ''} ${story.author ?? ''}`.toLocaleLowerCase().includes(needle))
      .sort((a, b) => {
        const comparison = (storyGenres(a)[0] || '').localeCompare(storyGenres(b)[0] || '')
        return sortOrder === 'genre-desc' ? -comparison : comparison
      })
  }, [stories, term, sortOrder])

  async function runSearch(selectedTagIds) {
    setTagIds(selectedTagIds)
    setStatus('loading')
    setError('')
    try {
      setStories(await searchStories(selectedTagIds))
      setStatus('ready')
    } catch (caught) {
      setStories([])
      setError(caught instanceof Error ? caught.message : 'Could not search stories.')
      setStatus('error')
    }
  }

  function submitSearch(event) {
    event.preventDefault()
    runSearch(tagIds)
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8">
      <h1 className="text-2xl font-semibold">{searchMode === 'stories' ? 'Search stories' : 'Search users'}</h1>
      <div className="mt-4 flex gap-2" role="group" aria-label="Search type">
        {['stories', 'users'].map(mode => (
          <button
            key={mode}
            type="button"
            aria-pressed={searchMode === mode}
            onClick={() => setSearchMode(mode)}
            className={`rounded-md border px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${searchMode === mode ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'}`}
          >
            {mode === 'stories' ? 'Stories' : 'Users'}
          </button>
        ))}
      </div>

      {searchMode === 'users' ? <UserSearch /> : (
      <>
      <form onSubmit={submitSearch} className="mt-5 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_auto]">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Title or author
          <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Search stories" className="min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm outline-primary" />
        </label>
        <button type="submit" className="self-end rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85">Search</button>
      </form>

      <div className="mt-5" aria-label="Filter stories by genre">
        <p className="mb-2 text-sm font-medium">Genre</p>
        <div className="flex flex-wrap gap-2">
          {[{ id: '', name: 'All genres' }, ...requiredTagOptions].map((tag) => (
            <button
              key={tag.id}
              type="button"
              onClick={() => runSearch(tag.id ? (tagIds.includes(tag.id) ? tagIds.filter(id => id !== tag.id) : [...tagIds, tag.id]) : [])}
              aria-pressed={tag.id ? tagIds.includes(tag.id) : tagIds.length === 0}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${(tag.id ? tagIds.includes(tag.id) : tagIds.length === 0) ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground'}`}
            >
              {tag.name}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-3">
        <h2 className="text-lg">Results</h2>
        <label className="flex items-center gap-2 text-sm">
          Sort by genre
          <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value)} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            <option value="genre-asc">A to Z</option>
            <option value="genre-desc">Z to A</option>
          </select>
        </label>
      </div>

      {status === 'loading' && <p className="mt-5 text-sm text-muted-foreground" role="status">Searching…</p>}
      {status === 'error' && <p className="mt-5 text-sm text-danger" role="alert">{error}</p>}
      {status === 'ready' && visibleStories.length === 0 && <p className="mt-5 text-sm text-muted-foreground">No stories found.</p>}
      {status === 'ready' && visibleStories.length > 0 && (
        <div className="mt-4 space-y-3">
          {visibleStories.map((story) => (
  <article
    key={story.storyId}
    className="flex gap-4 rounded-xl border border-border bg-card p-4"
  >
    <img
      src={story.coverUrl || placeholderCover}
      alt={`Cover of ${story.storyTitle}`}
      className="h-36 w-24 flex-none rounded-md object-cover sm:h-40 sm:w-28"
    />

    <div className="flex min-w-0 flex-col items-start">
      <div className="flex flex-wrap gap-1">
        {storyGenres(story).map(genre => (
          <span
            key={genre}
            className="rounded-md bg-secondary px-2 py-1 text-xs text-secondary-foreground"
          >
            {genre}
          </span>
        ))}
      </div>

      <h3 className="mt-1 text-lg">{story.storyTitle}</h3>

      <p className="mt-1 text-sm text-muted-foreground">
        by {story.author
          ? <Link
              to={`/profile/${encodeURIComponent(story.author)}`}
              className="hover:text-foreground"
            >
              {story.author}
            </Link>
          : 'Unknown author'}
      </p>
      {story.description?.trim() && <p className="mt-2 text-sm text-muted-foreground">{story.description.trim()}</p>}

      
<div className="mt-3 flex flex-wrap items-center gap-2">
  <Link
    to={`/story/${story.storyId}`}
    className="inline-block rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground"
  >
    Read story
  </Link>

  <BookmarkButton storyId={story.storyId} />
</div>

    </div>
  </article>
))}
        </div>
      )}
      </>
      )}
    </div>
  )
}
