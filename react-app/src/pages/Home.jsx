import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listFeedStories } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { storyGenres } from '../lib/tagRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'

export default function Home() {
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [activeGenre, setActiveGenre] = useState('All')

  const genres = ['All', ...new Set(stories.flatMap(storyGenres))]
  const visibleStories = activeGenre === 'All'
    ? stories
    : stories.filter((story) => storyGenres(story).includes(activeGenre))

  useEffect(() => {
    let active = true
    listFeedStories()
      .then((result) => {
        if (!active) return
        setStories(result)
        setStatus('ready')
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => { active = false }
  }, [])

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8">
      <h1 className="text-2xl font-semibold">Recommended for You</h1>
      <p className="mt-1 text-sm text-muted-foreground">Choose a story to read.</p>

      {status === 'loading' && <p className="mt-7 text-sm text-muted-foreground" role="status">Loading stories…</p>}
      {status === 'error' && <p className="mt-7 text-sm text-destructive" role="alert">Stories could not be loaded. Please try again later.</p>}
      {status === 'ready' && stories.length === 0 && <p className="mt-7 text-sm text-muted-foreground">No published stories are available yet.</p>}

      {status === 'ready' && stories.length > 0 && <>
        <div className="mt-6 flex gap-2 overflow-x-auto pb-2" aria-label="Filter stories by genre">
          {genres.map((genre) => (
            <button
              key={genre}
              type="button"
              onClick={() => setActiveGenre(genre)}
              aria-pressed={activeGenre === genre}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${activeGenre === genre ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-muted-foreground hover:text-foreground'}`}
            >
              {genre}
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-4">
        {visibleStories.map((story) => (
          <article key={story.storyId} className="flex gap-4 rounded-2xl border border-border bg-card p-4">
            <Link
              to={`/story/${story.storyId}`}
              aria-label={`Read ${story.storyTitle}`}
              className="flex-none rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <img
                src={story.coverUrl || placeholderCover}
                alt={`Cover of ${story.storyTitle}`}
                className="h-36 w-24 rounded-md object-cover sm:h-40 sm:w-28"
              />
            </Link>
            <div className="flex min-w-0 flex-col items-start">
              <h2 className="text-xl leading-tight">{story.storyTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">by {story.author
                ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
                : 'Unknown author'}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">{storyGenres(story).map(genre => (
                <span key={genre} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">{genre}</span>
              ))}</div>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{story.description || 'No description available.'}</p>
              {(story.rating != null || story.chapterCount != null) && (
                <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {story.rating != null && <span aria-label={`Rated ${story.rating} out of 5`}>★ {story.rating}</span>}
                  {story.chapterCount != null && <span>{story.chapterCount} {story.chapterCount === 1 ? 'chapter' : 'chapters'}</span>}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
  <Link
    to={`/story/${story.storyId}`}
    className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
  >
    Read
  </Link>
  <BookmarkButton storyId={story.storyId} />
</div>
            </div>
          </article>
        ))}
        </div>
      </>}
    </div>
  )
}
