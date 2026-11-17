import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listFeedStories } from '../lib/storyRepository.js'
import { listFollowingFeedStories } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { storyGenres } from '../lib/tagRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import StoryPreview from '../components/StoryPreview.jsx'

export default function Feed() {
  const [tab, setTab] = useState('feed')
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [selectedId, setSelectedId] = useState(null)

  useEffect(() => {
    let active = true
    const fetchStories = tab === 'feed' ? listFeedStories : listFollowingFeedStories

    setStatus('loading')
    fetchStories()
      .then((result) => {
        if (!active) return
        setStories(result)
        setStatus('ready')
        setSelectedId(null)
      })
      .catch(() => {
        if (active) setStatus('error')
      })
    return () => { active = false }
  }, [tab])

  const selectedStory = stories.find((story) => story.storyId === selectedId) ?? stories[0] ?? null

  const isEmpty = status === 'ready' && stories.length === 0

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8 lg:max-w-6xl">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Feed</h1>
      </div>
      
      <div className="mt-4 flex gap-4 border-b border-border">
        <button
          onClick={() => setTab('feed')}
          className={`px-4 py-2 font-medium transition-colors ${
            tab === 'feed'
              ? 'border-b-2 border-primary text-primary'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Feed
        </button>
        <button
          onClick={() => setTab('following')}
          className={`px-4 py-2 font-medium transition-colors ${
            tab === 'following'
              ? 'border-b-2 border-primary text-primary'
              : 'text-muted-foreground hover:text-foreground'
          }`}
        >
          Following
        </button>
      </div>

      <p className="mt-4 text-sm text-muted-foreground">
        {tab === 'feed' ? 'Recommended for You' : 'Stories from authors you follow'}
      </p>

      {status === 'loading' && <p className="mt-7 text-sm text-muted-foreground" role="status">Loading stories…</p>}
      {status === 'error' && <p className="mt-7 text-sm text-destructive" role="alert">Stories could not be loaded. Please try again later.</p>}
      
      {isEmpty && tab === 'feed' && (
        <p className="mt-7 text-sm text-muted-foreground">No published stories are available yet.</p>
      )}
      
      {isEmpty && tab === 'following' && (
        <div className="mt-7">
          <p className="text-sm text-muted-foreground">
            You're not following any authors yet. Follow authors to see their stories here.
          </p>
          <button
            onClick={() => setTab('feed')}
            className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Explore Stories
          </button>
        </div>
      )}

      {status === 'ready' && stories.length > 0 && <>
        <div className="mt-4 lg:flex lg:items-start lg:gap-8">
        <div className="space-y-4 lg:min-w-0 lg:flex-1">
        {stories.map((story) => (
          <article
            key={story.storyId}
            onMouseEnter={() => setSelectedId(story.storyId)}
            onFocus={() => setSelectedId(story.storyId)}
            onClick={() => setSelectedId(story.storyId)}
            className={`flex gap-4 rounded-2xl border border-border bg-card p-4${selectedStory?.storyId === story.storyId ? ' lg:border-primary' : ''}`}
          >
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
              <h2 className="w-full min-w-0 break-words [overflow-wrap:anywhere] text-xl leading-tight">{story.storyTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">by {story.author
                ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
                : 'Unknown author'}
              </p>
              <p className="mt-2 text-sm text-muted-foreground">{story.description?.trim() || 'N/A'}</p>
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
