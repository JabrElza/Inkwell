import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { searchStories } from '../lib/storyRepository.js'
import { requiredTagOptions, storyGenres } from '../lib/tagRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import BookmarkButton from '../components/BookmarkButton.jsx'


export default function Search() {
  const navigate = useNavigate()
  const [searchMode, setSearchMode] = useState('stories')
  const userSearchId = useId()
  const userSearchContainer = useRef(null)
  const userSearchVersion = useRef(0)
  const [userTerm, setUserTerm] = useState('')
  const [users, setUsers] = useState([])
  const [userStatus, setUserStatus] = useState('idle')
  const [userPopupOpen, setUserPopupOpen] = useState(false)
  const [activeUser, setActiveUser] = useState(-1)
  const [userRetry, setUserRetry] = useState(0)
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

  useEffect(() => {
    const query = userTerm.trim()
    const version = userSearchVersion.current
    const controller = new AbortController()
    let active = true

    if (searchMode !== 'users' || !query) {
      setUsers([])
      setUserStatus('idle')
      return () => controller.abort()
    }

    setUserStatus('loading')
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`backend/SearchUsers.php?${new URLSearchParams({ query })}`, {
          credentials: 'include',
          cache: 'no-store',
          signal: controller.signal,
        })
        const data = await response.json()
        if (!response.ok || data?.success !== true || !Array.isArray(data.users)
          || data.users.some(user => typeof user?.username !== 'string' || !user.username.trim())) {
          throw new Error('Invalid user search response')
        }
        if (!active || version !== userSearchVersion.current) return
        const uniqueUsers = [...new Map(data.users.map(user => [user.username, user])).values()]
        setUsers(uniqueUsers.slice(0, 8))
        setUserStatus('ready')
      } catch {
        if (!active || controller.signal.aborted || version !== userSearchVersion.current) return
        setUsers([])
        setUserStatus('error')
      }
    }, 250)

    return () => {
      active = false
      clearTimeout(timer)
      controller.abort()
    }
  }, [userTerm, userRetry, searchMode])

  useEffect(() => {
    function dismissUserPopup(event) {
      if (!userSearchContainer.current?.contains(event.target)) {
        setUserPopupOpen(false)
        setActiveUser(-1)
      }
    }
    document.addEventListener('pointerdown', dismissUserPopup)
    return () => document.removeEventListener('pointerdown', dismissUserPopup)
  }, [])

  function switchSearchMode(mode) {
    if (mode === searchMode) return
    userSearchVersion.current += 1
    setSearchMode(mode)
    setUserPopupOpen(false)
    setActiveUser(-1)
  }

  function handleSearchTabKeyDown(event) {
    let mode
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      mode = searchMode === 'stories' ? 'users' : 'stories'
    } else if (event.key === 'Home') {
      mode = 'stories'
    } else if (event.key === 'End') {
      mode = 'users'
    } else {
      return
    }
    event.preventDefault()
    switchSearchMode(mode)
    event.currentTarget.parentElement.querySelector(`[data-search-mode="${mode}"]`)?.focus()
  }

  function changeUserSearch(event) {
    userSearchVersion.current += 1
    setUserTerm(event.target.value)
    setUsers([])
    setActiveUser(-1)
    setUserStatus(event.target.value.trim() ? 'loading' : 'idle')
    setUserPopupOpen(Boolean(event.target.value.trim()))
  }

  function handleUserSearchKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault()
      setUserPopupOpen(false)
      setActiveUser(-1)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setUserPopupOpen(Boolean(userTerm.trim()))
      if (users.length) {
        setActiveUser(index => event.key === 'ArrowDown'
          ? (index + 1) % users.length
          : index <= 0 ? users.length - 1 : index - 1)
      }
    } else if (event.key === 'Enter' && userPopupOpen && activeUser >= 0 && users[activeUser]) {
      event.preventDefault()
      setUserPopupOpen(false)
      navigate(`/profile/${encodeURIComponent(users[activeUser].username)}`)
    }
  }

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
      <h1 className="text-2xl font-semibold">Search</h1>
      <div role="tablist" aria-label="Search type" className="mt-4 mb-5 flex gap-2 border-b border-border">
        {[{ mode: 'stories', label: 'Stories' }, { mode: 'users', label: 'Users' }].map(({ mode, label }) => (
          <button
            key={mode}
            id={`${userSearchId}-${mode}-tab`}
            type="button"
            role="tab"
            data-search-mode={mode}
            aria-selected={searchMode === mode}
            aria-controls={`${userSearchId}-${mode}-panel`}
            tabIndex={searchMode === mode ? 0 : -1}
            onClick={() => switchSearchMode(mode)}
            onKeyDown={handleSearchTabKeyDown}
            className={`border-b-2 px-4 py-2 text-sm font-semibold ${searchMode === mode ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <section id={`${userSearchId}-users-panel`} role="tabpanel" aria-labelledby={`${userSearchId}-users-tab`} hidden={searchMode !== 'users'}>
        <h2 id={`${userSearchId}-heading`} className="text-xl font-semibold">Search users</h2>
        <div
          ref={userSearchContainer}
          className="relative mt-3"
          onBlur={event => {
            if (!event.currentTarget.contains(event.relatedTarget)) {
              setUserPopupOpen(false)
              setActiveUser(-1)
            }
          }}
        >
          <label htmlFor={`${userSearchId}-input`} className="mb-1 block text-sm font-medium">Username</label>
          <input
            id={`${userSearchId}-input`}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={userPopupOpen && Boolean(userTerm.trim())}
            aria-controls={`${userSearchId}-results`}
            aria-activedescendant={userPopupOpen && activeUser >= 0 && users[activeUser] ? `${userSearchId}-option-${activeUser}` : undefined}
            aria-describedby={`${userSearchId}-feedback`}
            autoComplete="off"
            maxLength={100}
            value={userTerm}
            onChange={changeUserSearch}
            onFocus={() => setUserPopupOpen(Boolean(userTerm.trim()))}
            onKeyDown={handleUserSearchKeyDown}
            placeholder="Search by username"
            className="w-full min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm outline-primary"
          />
          {userPopupOpen && userTerm.trim() && (
            <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-xl border border-border bg-card p-2 shadow-lg">
              <p id={`${userSearchId}-feedback`} role="status" aria-live="polite" className="px-2 text-sm text-muted-foreground">
                {userStatus === 'loading' ? 'Searching users…'
                  : userStatus === 'error' ? 'Could not search users. Please try again.'
                  : userStatus === 'ready' && users.length === 0 ? 'No users found.'
                  : userStatus === 'ready' ? `${users.length} user${users.length === 1 ? '' : 's'} found.` : ''}
              </p>
              <ul id={`${userSearchId}-results`} role="listbox" aria-label="Matching users" aria-busy={userStatus === 'loading'} className="max-h-64 overflow-y-auto">
                {users.map((user, index) => (
                  <li key={user.username} role="none">
                    <Link
                      id={`${userSearchId}-option-${index}`}
                      role="option"
                      aria-selected={activeUser === index}
                      tabIndex={-1}
                      to={`/profile/${encodeURIComponent(user.username)}`}
                      onMouseDown={event => event.preventDefault()}
                      onMouseEnter={() => setActiveUser(index)}
                      onClick={() => setUserPopupOpen(false)}
                      className={`block break-words rounded-md px-3 py-2 text-sm ${activeUser === index ? 'bg-muted text-foreground' : 'hover:bg-muted'}`}
                    >
                      {user.username}
                    </Link>
                  </li>
                ))}
              </ul>
              {userStatus === 'error' && (
                <button type="button" onClick={() => { setUserStatus('loading'); setUserRetry(value => value + 1) }} className="mt-2 rounded-md border border-border px-3 py-1.5 text-sm">Try again</button>
              )}
            </div>
          )}
        </div>
      </section>
      <section id={`${userSearchId}-stories-panel`} role="tabpanel" aria-labelledby={`${userSearchId}-stories-tab`} hidden={searchMode !== 'stories'}>
      <h2 className="text-xl font-semibold">Search stories</h2>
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
      <p className="mt-2 text-sm text-muted-foreground">{story.description?.trim() || 'N/A'}</p>

      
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
      </section>
    </div>
  )
}
