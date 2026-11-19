import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { listFeedStories } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { storyGenres } from '../lib/tagRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import StoryPreview from '../components/StoryPreview.jsx'
import { useFeedScrollRestoration } from '../lib/feedScroll.js'

export default function Home() {
  const location = useLocation()
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [selectedId, setSelectedId] = useState(null)
  const saveScrollForStory = useFeedScrollRestoration('home', status === 'ready', location.key)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (!active) return null
        setStatus('loading')
        return listFeedStories()
      })
      .then((result) => {
        if (!active || result === null) return
        setStories(result)
        setStatus('ready')
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => { active = false }
  }, [location.key])

  const selectedStory = stories.find((story) => story.storyId === selectedId) ?? stories[0] ?? null

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8 lg:max-w-6xl">
      <h1 className="text-2xl font-semibold">Recommended for You</h1>
      <p className="mt-1 text-sm text-muted-foreground">Choose a story to read.</p>

      {status === 'loading' && <p className="mt-7 text-sm text-muted-foreground" role="status">Loading stories…</p>}
      {status === 'error' && <p className="mt-7 text-sm text-destructive" role="alert">Stories could not be loaded. Please try again later.</p>}
      {status === 'ready' && stories.length === 0 && <p className="mt-7 text-sm text-muted-foreground">No published stories are available yet.</p>}

      {status === 'ready' && stories.length > 0 && <>
        <div className="mt-4 lg:flex lg:items-start lg:gap-8">
        <div className="space-y-4 lg:min-w-0 lg:flex-1">
        {stories.map((story) => (
          <article
            key={story.storyId}
            data-feed-story-id={story.storyId}
            onMouseEnter={() => setSelectedId(story.storyId)}
            onFocus={() => setSelectedId(story.storyId)}
            onClick={() => setSelectedId(story.storyId)}
            className={`flex gap-4 rounded-2xl border border-border bg-card p-4${selectedStory?.storyId === story.storyId ? ' lg:border-primary' : ''}`}
          >
            <Link
              to={`/story/${story.storyId}`}
              state={{ returnTo: '/home', feedKey: 'home' }}
              onClick={() => saveScrollForStory(story.storyId)}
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
              <h2 className="w-full min-w-0 break-words [overflow-wrap:anywhere] text-xl leading-tight">{story.storyTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">by {story.author
                ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
                : 'Unknown author'}
              </p>
              {story.description?.trim() && <p className="mt-2 text-sm text-muted-foreground">{story.description.trim()}</p>}
              <div className="mt-2 flex flex-wrap gap-1">{storyGenres(story).map(genre => (
                <span key={genre} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">{genre}</span>
              ))}</div>
              {(story.rating != null || story.chapterCount != null) && (
                <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {story.rating != null && <span aria-label={`Rated ${story.rating} out of 5`}>★ {story.rating}</span>}
                  {story.chapterCount != null && <span>{story.chapterCount} {story.chapterCount === 1 ? 'chapter' : 'chapters'}</span>}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
  <Link
    to={`/story/${story.storyId}`}
    state={{ returnTo: '/home', feedKey: 'home' }}
    onClick={() => saveScrollForStory(story.storyId)}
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
        <StoryPreview story={selectedStory} />
        </div>
      </>}
    </div>
  )
}
