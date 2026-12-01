import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { listFeedStories, listLocalStories } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { genreLabel, storyGenres } from '../lib/tagRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import StoryPreview from '../components/StoryPreview.jsx'
import { useFeedScrollRestoration } from '../lib/feedScroll.js'
import { useTranslation } from 'react-i18next'

export default function Home() {
  const location = useLocation()
  const { t } = useTranslation()
  const [stories, setStories] = useState([])
  const [status, setStatus] = useState('loading')
  const [selectedId, setSelectedId] = useState(null)
  const [localOpen, setLocalOpen] = useState(false)
  const [localStatus, setLocalStatus] = useState('loading')
  const [localData, setLocalData] = useState({ city: '', stories: [] })

  useEffect(() => {
    if (!localOpen) return
    let active = true
    listLocalStories().then(data => {
      if (active) { setLocalData(data); setLocalStatus('ready') }
    }).catch(() => { if (active) setLocalStatus('error') })
    const onKey = event => { if (event.key === 'Escape') setLocalOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => { active = false; window.removeEventListener('keydown', onKey) }
  }, [localOpen])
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
      <h1 className="text-2xl font-semibold">{t('home.title')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t('home.subtitle')}</p>

      <button id="local-toggle" type="button" aria-expanded={localOpen} aria-controls="local-stories" onClick={() => { if (!localOpen) setLocalStatus('loading'); setLocalOpen(!localOpen) }}
        className="mt-4 inline-flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-2 font-semibold">
        {t('home.local')} <span aria-hidden="true">{localOpen ? '▴' : '▾'}</span>
      </button>
      <section id="local-stories" hidden={!localOpen} aria-labelledby="local-title" className="mt-4 rounded-2xl border border-border bg-muted p-4 sm:p-5">
        {localOpen && <>
          <h2 id="local-title" className="text-xl font-semibold">{t('home.localStories')}</h2>
          {localStatus === 'loading' && <p role="status" className="mt-4">{t('home.loadingLocalStories')}</p>}
          {localStatus === 'error' && <p role="alert" className="mt-4">{t('home.localStoriesCouldNotBeLoadedPleaseTry')}</p>}
          {localStatus === 'ready' && !localData.city && <p className="mt-4">{t('home.addACityToYour')}<Link to="/profile" className="underline">{t('navigation.profile')}</Link>{t('home.toFindLocalStories')}</p>}
          {localStatus === 'ready' && localData.city && localData.stories.length === 0 && <p className="mt-4">{t('home.noLocalStoriesAreAvailableAtTheMoment')}</p>}
          <div className="mt-3 space-y-3">
            {localStatus === 'ready' && localData.stories.map(story => (
              <article key={story.storyId} className="flex gap-3 rounded-2xl border border-border bg-card p-3 sm:gap-4 sm:p-4">
                <Link to={`/story/${story.storyId}`} state={{ returnTo: '/home' }} className="shrink-0">
                  <img src={story.coverUrl || placeholderCover} alt={t('storyFeedPage.coverOf', { title: story.storyTitle })} className="h-36 w-24 rounded-md object-cover sm:h-40 sm:w-28" />
                </Link>
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <h3 className="text-xl leading-tight">{story.storyTitle}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{t('collaboratingStories.by')}{story.author ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:underline">{story.author}</Link> : t('common.unknownAuthor')}</p>
                  {story.description?.trim() && <p className="mt-2 text-sm text-muted-foreground">{story.description.trim()}</p>}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link to={`/story/${story.storyId}`} state={{ returnTo: '/home' }} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">{t('home.read')}</Link>
                    <BookmarkButton storyId={story.storyId} />
                  </div>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-5 flex items-center gap-3 border-t-2 border-border pt-4 text-sm font-semibold text-muted-foreground">
            <span>End of local stories</span>
            <button type="button" onClick={() => { setLocalOpen(false); document.getElementById('local-toggle')?.focus() }} className="ml-auto rounded-md border border-border px-3 py-1">{t('common.close')}</button>
          </div>
        </>}
      </section>
      {localOpen && <h2 className="mt-6 border-t-2 border-border pt-4 text-xl font-semibold">{t('home.title')}</h2>}

      {status === 'loading' && <p className="mt-7 text-sm text-muted-foreground" role="status">{t('home.loadingStories')}</p>}
      {status === 'error' && <p className="mt-7 text-sm text-destructive" role="alert">{t('home.storiesCouldNotBeLoadedPleaseTryAgain')}</p>}
      {status === 'ready' && stories.length === 0 && <p className="mt-7 text-sm text-muted-foreground">{t('home.noPublishedStoriesAreAvailableYet')}</p>}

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
              aria-label={t('home.readStory', { title: story.storyTitle })}
              className="flex-none rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <img
                src={story.coverUrl || placeholderCover}
                alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
                className="h-36 w-24 rounded-md object-cover sm:h-40 sm:w-28"
              />
            </Link>
            <div className="flex min-w-0 flex-col items-start">
              <h2 className="w-full min-w-0 break-words [overflow-wrap:anywhere] text-xl leading-tight">{story.storyTitle}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('collaboratingStories.by')}{' '}{story.author
                ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
                : t('common.unknownAuthor')}
              </p>
              {story.description?.trim() && <p className="mt-2 text-sm text-muted-foreground">{story.description.trim()}</p>}
              <div className="mt-2 flex flex-wrap gap-1">{storyGenres(story).map(genre => (
                <span key={genre} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">
                  {genre === 'Uncategorized' ? t('home.uncategorized') : genreLabel(genre, t)}
                </span>
              ))}</div>
              {(story.rating != null || story.chapterCount != null) && (
                <div className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  {story.rating != null && <span aria-label={t('storyFeedPage.rated', { rating: story.rating })}>★ {story.rating}</span>}
                  {story.chapterCount != null && <span>{t('storyFeedPage.chapterCount', { count: story.chapterCount })}</span>}
                </div>
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Link
                  to={`/story/${story.storyId}`}
                  state={{ returnTo: '/home', feedKey: 'home' }}
                  onClick={() => saveScrollForStory(story.storyId)}
                  className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >{t('home.read')}</Link>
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
