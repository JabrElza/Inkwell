import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { searchStories } from '../lib/storyRepository.js'
import { requiredTagOptions, storyGenres } from '../lib/tagRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import BookmarkButton from '../components/BookmarkButton.jsx'


export default function Search() {
  const [term, setTerm] = useState('')
  const [tagId, setTagId] = useState('')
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

  async function submitSearch(event) {
    event.preventDefault()
    setStatus('loading')
    setError('')
    try {
      setStories(await searchStories(tagId))
      setStatus('ready')
    } catch (caught) {
      setStories([])
      setError(caught instanceof Error ? caught.message : 'Could not search stories.')
      setStatus('error')
    }
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8">
      <h1 className="text-2xl font-semibold">Search stories</h1>
      <form onSubmit={submitSearch} className="mt-5 grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[1fr_12rem_auto]">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Title or author
          <input value={term} onChange={(event) => setTerm(event.target.value)} placeholder="Search stories" className="min-w-0 rounded-md border border-border bg-background px-3 py-2 text-sm outline-primary" />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Genre tag
          <select value={tagId} onChange={(event) => setTagId(event.target.value)} className="rounded-md border border-border bg-background px-3 py-2 text-sm outline-primary">
            <option value="">All genres</option>
            {requiredTagOptions.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}
          </select>
        </label>
        <button type="submit" className="self-end rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85">Search</button>
      </form>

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
    </div>
  )
}
