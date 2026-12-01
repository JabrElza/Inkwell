import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { useFeedScrollRestoration } from '../lib/feedScroll.js'
import { genreLabel, storyGenres } from '../lib/tagRepository.js'
import BookmarkButton from './BookmarkButton.jsx'
import StoryPreview from './StoryPreview.jsx'
import { useTranslation } from 'react-i18next'

function StoryCard({ story, selected, onSelect, onRead, feedKey }) {
  const { t } = useTranslation()
  const storyRoute = `/story/${story.storyId}`
  const routeState = { returnTo: `/${feedKey}`, feedKey }

  return (
    <article
      data-feed-story-id={story.storyId}
      onMouseEnter={() => onSelect(story.storyId)}
      onFocus={() => onSelect(story.storyId)}
      onClick={() => onSelect(story.storyId)}
      className={`flex gap-3 rounded-2xl border border-border bg-card p-3 transition-all duration-200 sm:gap-4 sm:p-4 ${
        selected ? 'lg:border-primary' : ''
      }`}
    >
      <Link
        to={storyRoute}
        state={routeState}
        onClick={() => onRead(story.storyId)}
        aria-label={t('storyFeedPage.readStory', { title: story.storyTitle })}
        className="flex-none rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <img
          src={story.coverUrl || placeholderCover}
          alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
          className="h-32 w-20 rounded-md object-cover sm:h-36 sm:w-24 md:h-40 md:w-28"
        />
      </Link>
      <div className="flex min-w-0 flex-col items-start gap-1 sm:gap-1.5">
        <h2 className="w-full min-w-0 break-words [overflow-wrap:anywhere] text-base leading-tight sm:text-lg md:text-xl">
          {story.storyTitle}
        </h2>
        <p className="text-xs text-muted-foreground sm:text-sm">{t('collaboratingStories.by')}{' '}{story.author
            ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
            : t('common.unknownAuthor')}
        </p>
        {story.description?.trim() && <p className="text-xs text-muted-foreground sm:text-sm">{story.description.trim()}</p>}
        <div className="mt-1 flex flex-wrap gap-1">
          {storyGenres(story).map((genre) => (
            <span key={genre} className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
              {genreLabel(genre, t)}
            </span>
          ))}
        </div>
        {(story.rating != null || story.chapterCount != null) && (
          <div className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground sm:gap-x-3">
            {story.rating != null && <span aria-label={t('storyFeedPage.rated', { rating: story.rating })}>★ {story.rating}</span>}
            {story.chapterCount != null && <span>{t('storyFeedPage.chapterCount', { count: story.chapterCount })}</span>}
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-3">
          <Link
            to={storyRoute}
            state={routeState}
            onClick={() => onRead(story.storyId)}
            className="inline-flex rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-all duration-200 hover:opacity-90 hover:shadow-md active:opacity-75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:px-4 sm:py-2 sm:text-sm"
          >{t('home.read')}</Link>
          <BookmarkButton storyId={story.storyId} />
        </div>
      </div>
    </article>
  )
}

export default function StoryFeedPage({
  feedKey,
  loadStories,
  title,
  description,
  emptyMessage,
  emptyContent,
  showRetry = false,
}) {
  const { t } = useTranslation()
  const location = useLocation()
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')
  const [selectedId, setSelectedId] = useState(null)
  const [reloadKey, setReloadKey] = useState(0)
  const saveScrollForStory = useFeedScrollRestoration(feedKey, status === 'ready', location.key)

  useEffect(() => {
    let active = true

    Promise.resolve()
      .then(() => {
        if (!active) return null
        setStatus('loading')
        setError('')
        setSelectedId(null)
        return loadStories()
      })
      .then((result) => {
        if (!active || result === null) return
        setStories(result)
        setStatus('ready')
      })
      .catch((requestError) => {
        if (!active) return
        setStories([])
        setError(requestError instanceof Error ? requestError.message : t('storyFeedPage.loadError'))
        setStatus('error')
      })

    return () => { active = false }
  }, [loadStories, location.key, reloadKey, t])

  const selectedStory = stories.find((story) => story.storyId === selectedId) ?? stories[0] ?? null

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 pb-20 md:px-6 md:pb-8 lg:max-w-6xl">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{description}</p>

      {status === 'loading' && <p className="mt-7 text-sm text-muted-foreground" role="status">{t('home.loadingStories')}</p>}
      {status === 'error' && (
        <div className="mt-8 rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
          <p className="font-medium text-destructive" role="alert">{error || t('storyFeedPage.loadErrorMessage')}</p>
          {showRetry && (
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
            >{t('storyFeedPage.tryAgain')}</button>
          )}
        </div>
      )}
      {status === 'ready' && stories.length === 0 && (emptyContent || (
        <p className="mt-7 text-sm text-muted-foreground">{emptyMessage}</p>
      ))}

      {status === 'ready' && stories.length > 0 && (
        <div className="mt-4 lg:flex lg:items-start lg:gap-8">
          <div className="space-y-3 sm:space-y-4 lg:min-w-0 lg:flex-1">
            {stories.map((story) => (
              <StoryCard
                key={story.storyId}
                story={story}
                selected={selectedStory?.storyId === story.storyId}
                onSelect={setSelectedId}
                onRead={saveScrollForStory}
                feedKey={feedKey}
              />
            ))}
          </div>
          <StoryPreview story={selectedStory} />
        </div>
      )}
    </div>
  )
}
