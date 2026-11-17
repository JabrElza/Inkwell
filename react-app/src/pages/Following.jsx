import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { listFollowingFeedStories } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { storyGenres } from '../lib/tagRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import StoryPreview from '../components/StoryPreview.jsx'
import { restoreFeedScroll, saveFeedScroll } from '../lib/feedScroll.js'

export default function Following() {
  const location = useLocation()
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (!active) return
        setStatus('loading')
        setError('')
        setSelectedId(null)
        return listFollowingFeedStories()
      })
      .then((result) => {
        if (!active) return
        setStories(result)
        setStatus('ready')
      })
      .catch((requestError) => {
        if (!active) return
        setStories([])
        setError(requestError instanceof Error ? requestError.message : 'Unable to load stories')
        setStatus('error')
      })

    return () => { active = false }
  }, [location.key, reloadKey])

  useEffect(() => {
    if (status !== 'ready') return undefined

    const frame = window.requestAnimationFrame(() => restoreFeedScroll('following'))
    const save = () => saveFeedScroll('following')
    window.addEventListener('pagehide', save)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('pagehide', save)
      save()
    }
  }, [status])

  const selectedStory = stories.find((story) => story.storyId === selectedId) ?? stories[0] ?? null

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8 lg:max-w-6xl">
      <div className="flex items-center gap-2">
        <h1 className="text-2xl font-semibold">Following</h1>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">Stories from authors you follow.</p>

      {status === 'loading' && <p className="mt-7 text-sm text-muted-foreground" role="status">Loading stories…</p>}
      {status === 'error' && (
        <div className="mt-8 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <p className="font-medium text-destructive" role="alert">{error}</p>
          <button
            type="button"
            onClick={() => setReloadKey((key) => key + 1)}
            className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            Try again
          </button>
        </div>
      )}
      {status === 'ready' && stories.length === 0 && (
        <div className="mt-8 sm:mt-12 flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card/50 px-4 py-8 sm:px-6 sm:py-12 text-center">
          <span className="text-5xl sm:text-6xl mb-4">💙</span>
          <p className="text-base font-medium text-foreground mb-2">
            You're not following any authors yet. Follow authors to see their stories here.
          </p>
          <Link
            to="/home"
            className="inline-flex rounded-md bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition-all duration-200 hover:opacity-90 hover:shadow-lg active:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Explore Stories
          </Link>
        </div>
      )}

      {status === 'ready' && stories.length > 0 && <>
        <div className="mt-4 lg:flex lg:items-start lg:gap-8">
        <div className="space-y-3 sm:space-y-4 lg:min-w-0 lg:flex-1">
        {stories.map((story) => (
          <article
            key={story.storyId}
            onMouseEnter={() => setSelectedId(story.storyId)}
            onFocus={() => setSelectedId(story.storyId)}
            onClick={() => setSelectedId(story.storyId)}
            className={`flex gap-3 sm:gap-4 rounded-2xl border border-border bg-card p-3 sm:p-4 transition-all duration-200 cursor-pointer hover:shadow-md hover:-translate-y-0.5 ${selectedStory?.storyId === story.storyId ? 'lg:border-primary lg:shadow-lg lg:shadow-primary/20' : 'hover:border-border/80'}`}
          >
            <Link
              to={`/story/${story.storyId}`}
              aria-label={`Read ${story.storyTitle}`}
              className="flex-none rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-transform duration-200 hover:scale-105"
            >
              <img
                src={story.coverUrl || placeholderCover}
                alt={`Cover of ${story.storyTitle}`}
                className="h-32 w-20 rounded-md object-cover sm:h-36 sm:w-24 md:h-40 md:w-28 transition-transform duration-200"
              />
            </Link>
            <div className="flex min-w-0 flex-col items-start gap-1 sm:gap-1.5">
              <h2 className="w-full min-w-0 break-words [overflow-wrap:anywhere] text-base sm:text-lg md:text-xl leading-tight font-semibold">{story.storyTitle}</h2>
              <p className="text-xs sm:text-sm text-muted-foreground">by {story.author
                ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground transition-colors">{story.author}</Link>
                : 'Unknown author'}
              </p>
              <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">{story.description?.trim() || 'N/A'}</p>
              <div className="mt-1 flex flex-wrap gap-1">{storyGenres(story).slice(0, 2).map(genre => (
                <span key={genre} className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">{genre}</span>
              ))}</div>
              {(story.rating != null || story.chapterCount != null) && (
                <div className="mt-1 flex flex-wrap gap-x-2 sm:gap-x-3 text-xs text-muted-foreground">
                  {story.rating != null && <span aria-label={`Rated ${story.rating} out of 5`}>★ {story.rating}</span>}
                  {story.chapterCount != null && <span>{story.chapterCount} {story.chapterCount === 1 ? 'chapter' : 'chapters'}</span>}
                </div>
              )}
                <span className={`mt-1 rounded-full px-2 py-0.5 text-xs font-medium ${
                  story.readState === 'started'
                    ? 'bg-primary/10 text-primary'
                    : 'bg-secondary text-secondary-foreground'
                }`}>
                  {story.readState === 'started'
                    ? `Continue reading${Number.isFinite(story.readingProgress) ? ` · ${story.readingProgress}%` : ''}`
                    : 'Unread'}
                </span>
              <div className="mt-2 sm:mt-3 flex flex-wrap items-center gap-2">
  <Link
    to={`/story/${story.storyId}`}
    className="inline-flex rounded-md bg-primary px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-semibold text-primary-foreground transition-all duration-200 hover:opacity-90 hover:shadow-md active:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
