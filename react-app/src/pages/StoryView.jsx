import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { getChapter, getStory, getTableOfContents } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { storyGenres } from '../lib/tagRepository.js'
import CommentSection from '../components/CommentSection.jsx'
import AnnotatedChapter from '../components/AnnotatedChapter.jsx'
import { getStoryRating, submitStoryRating } from '../lib/ratingRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import ReportButton from '../components/ReportButton.jsx'
import { getAnnotations } from '../lib/annotationRepository.js'

function readableBlocks(html) {
  if (!html) return []

  const document = new DOMParser().parseFromString(html, 'text/html')
  const nodes = Array.from(document.body.childNodes)

  return nodes.flatMap((node) => {
    const text = node.textContent?.trim()
    if (!text) return []

    const tag = node.nodeType === Node.ELEMENT_NODE ? node.nodeName.toLowerCase() : 'p'
    return [{ tag, text }]
  })
}

function readAnnotationsHidden(storyId) {
  try {
    return window.sessionStorage.getItem(`inkwell-annotations-hidden-${storyId}`) === 'true'
  } catch {
    return false
  }
}

async function copyTextToClipboard(text) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard API is unavailable')
    await navigator.clipboard.writeText(text)
  } catch (clipboardError) {
    const textArea = document.createElement('textarea')
    textArea.value = text
    textArea.setAttribute('readonly', '')
    textArea.style.position = 'fixed'
    textArea.style.opacity = '0'
    document.body.appendChild(textArea)
    textArea.select()
    let copied
    try {
      copied = document.execCommand('copy')
    } finally {
      textArea.remove()
    }
    if (!copied) throw clipboardError
  }
}

export default function StoryView() {
  const { storyId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [story, setStory] = useState(null)
  const [storyStatus, setStoryStatus] = useState('loading')
  const [coverOpen, setCoverOpen] = useState(false)
  const [selectedChapterId, setSelectedChapterId] = useState(null)
  const [chapter, setChapter] = useState(null)
  const [chapterStatus, setChapterStatus] = useState('ready')
  const [showContents, setShowContents] = useState(false)
  const [contents, setContents] = useState(null)
  const [contentsStatus, setContentsStatus] = useState('ready')
  const [showReadingSettings, setShowReadingSettings] = useState(false)
  const [fontSize, setFontSize] = useState(17)
  const [lineSpacing, setLineSpacing] = useState(1.9)
  const [annotationVisibility, setAnnotationVisibility] = useState(() => ({
    storyId,
    hidden: readAnnotationsHidden(storyId),
  }))
  const [annotationCheck, setAnnotationCheck] = useState({
    story: null,
    status: 'loading',
    hasAnnotations: false,
  })

  const [showRatingSelector, setShowRatingSelector] = useState(false)
  const [hoveredRating, setHoveredRating] = useState(0)
  const [userRating, setUserRating] = useState(null)
  const [averageRating, setAverageRating] = useState(null)
  const [ratingSubmitting, setRatingSubmitting] = useState(false)
  const [ratingError, setRatingError] = useState('')

  const currentScrollPercentageRef = useRef(0)
  const chapterContentRef = useRef(null)
  const [savedProgress, setSavedProgress] = useState({
    chapterId: null,
    scrollPercentage: null,
  })
  const [isFirstStoryLoad, setIsFirstStoryLoad] = useState(true)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [highlightScrollPosition, setHighlightScrollPosition] = useState(false)
  const [scrollAnnouncementText, setScrollAnnouncementText] = useState('')

  useEffect(() => {
    if (!coverOpen) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape') setCoverOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [coverOpen])

  useEffect(() => {
    let active = true

    async function loadStory() {
      setStoryStatus('loading')
      setCoverOpen(false)
      setStory(null)
      setChapter(null)
      setSelectedChapterId(null)
      setShowContents(false)
      setContents(null)
      setContentsStatus('ready')
      setIsFirstStoryLoad(true)
      setSavedProgress({ chapterId: null, scrollPercentage: null })

      try {
        const progressPromise = (async () => {
          try {
            const query = new URLSearchParams({ storyId: String(storyId) })
            const response = await fetch(`backend/GetProgress.php?${query}`, {
              credentials: 'include',
              cache: 'no-store',
            })
            const data = await response.json()
            return response.ok && data.success && Number(data.storyId) === Number(storyId)
              ? { chapterId: data.chapterId, scrollPercentage: data.scrollPercentage }
              : null
          } catch (error) {
            console.error('Failed to load reading progress:', error)
            return null
          }
        })()
        const [result, progress] = await Promise.all([getStory(storyId), progressPromise])
        if (!active) return

        if (!result) {
          setStoryStatus('not-found')
          return
        }

        const savedChapter = result.chapters?.find(
          (item) => Number(item.chapterId) === Number(progress?.chapterId)
        )
        setSavedProgress(progress ?? { chapterId: null, scrollPercentage: null })
        setStory(result)
        setSelectedChapterId(savedChapter?.chapterId ?? result.chapters[0]?.chapterId ?? null)
        setIsFirstStoryLoad(Boolean(
          savedChapter
          && progress?.scrollPercentage !== null
          && progress?.scrollPercentage !== undefined
        ))
        setStoryStatus('ready')
      } catch {
        if (active) {
          setIsFirstStoryLoad(false)
          setStoryStatus('error')
        }
      }
    }

    loadStory()
    return () => { active = false }
  }, [storyId])

  useEffect(() => {
    let active = true
    const chapterIds = story?.chapters?.map((item) => item.chapterId) ?? []

    if (!story) return () => { active = false }

    Promise.all(chapterIds.map((chapterId) => getAnnotations(chapterId)))
      .then((results) => {
        if (!active) return
        const hasAnnotations = results.some((annotations) => annotations.length > 0)
        setAnnotationCheck((current) => current.story === story && current.hasAnnotations
          ? current
          : { story, status: 'ready', hasAnnotations })
      })
      .catch(() => {
        if (active) {
          setAnnotationCheck((current) => current.story === story && current.hasAnnotations
            ? current
            : { story, status: 'error', hasAnnotations: false })
        }
      })

    return () => { active = false }
  }, [storyId, story])

  useEffect(() => {
    let active = true

    async function loadChapter() {
      if (selectedChapterId === null) {
        setChapter(null)
        setChapterStatus('ready')
        return
      }

      setChapterStatus('loading')
      setChapter(null)
      try {
        const result = await getChapter(selectedChapterId)
        if (!active) return
        const belongsToStory = Number(result?.storyId) === Number(storyId)
        setChapter(belongsToStory ? result : null)
        setChapterStatus(belongsToStory ? 'ready' : 'error')
      } catch {
        if (active) {
          setChapter(null)
          setChapterStatus('error')
        }
      }
    }

    loadChapter()
    return () => { active = false }
  }, [selectedChapterId, storyId])

  // Reset scroll position when chapter changes
  useEffect(() => {
    currentScrollPercentageRef.current = 0
  }, [selectedChapterId])

  useEffect(() => {
    if (chapter && isFirstStoryLoad && savedProgress.chapterId === selectedChapterId && savedProgress.scrollPercentage !== undefined && savedProgress.scrollPercentage !== null) {
      let highlightTimer
      const restoreTimer = setTimeout(() => {
        const chapterContent = chapterContentRef.current
        if (!chapterContent) return
        const chapterTop = chapterContent.getBoundingClientRect().top + window.scrollY
        const scrollHeight = Math.max(0, chapterContent.offsetHeight - window.innerHeight)
        const clampedPercentage = Math.max(0, Math.min(100, savedProgress.scrollPercentage || 0))
        const scrollTop = chapterTop + (clampedPercentage / 100) * scrollHeight
        window.scrollTo({ top: scrollTop, behavior: 'smooth' })
        
        setHighlightScrollPosition(true)
        highlightTimer = setTimeout(() => {
          setHighlightScrollPosition(false)
        }, 2000)
        
        setScrollAnnouncementText(
          `Scrolled to ${Math.round(clampedPercentage)}% through chapter`
        )
        setTimeout(() => setScrollAnnouncementText(''), 1000)
        setIsFirstStoryLoad(false)
      }, 300)
      return () => {
        clearTimeout(restoreTimer)
        clearTimeout(highlightTimer)
      }
    }
  }, [chapter, savedProgress.scrollPercentage, isFirstStoryLoad, selectedChapterId, savedProgress.chapterId])

  useEffect(() => {
    function handleOrientationChange() {
      if (chapter && savedProgress.scrollPercentage !== undefined && chapterContentRef.current) {
        setTimeout(() => {
          const chapterContent = chapterContentRef.current
          if (!chapterContent) return
          const chapterTop = chapterContent.getBoundingClientRect().top + window.scrollY
          const scrollHeight = Math.max(0, chapterContent.offsetHeight - window.innerHeight)
          const clampedPercentage = Math.max(0, Math.min(100, savedProgress.scrollPercentage || 0))
          const scrollTop = chapterTop + (clampedPercentage / 100) * scrollHeight
          window.scrollTo({ top: scrollTop, behavior: 'smooth' })
        }, 300)
      }
    }

    window.addEventListener('orientationchange', handleOrientationChange)
    window.addEventListener('resize', handleOrientationChange)
    
    return () => {
      window.removeEventListener('orientationchange', handleOrientationChange)
      window.removeEventListener('resize', handleOrientationChange)
    }
  }, [chapter, savedProgress.scrollPercentage])

  useEffect(() => {
    function handleScroll() {
      const chapterContent = chapterContentRef.current
      let scrollPercent = 0
      if (chapterContent) {
        const chapterTop = chapterContent.getBoundingClientRect().top + window.scrollY
        const scrollHeight = chapterContent.offsetHeight - window.innerHeight
        if (scrollHeight > 0) {
          scrollPercent = Math.max(0, Math.min(100, ((window.scrollY - chapterTop) / scrollHeight) * 100))
        }
      }
      currentScrollPercentageRef.current = scrollPercent
      setShowBackToTop(window.scrollY > 500)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    if (
      selectedChapterId === null
      || isFirstStoryLoad
      || !chapter
      || Number(story?.storyId) !== Number(storyId)
      || Number(chapter.chapterId) !== Number(selectedChapterId)
    ) return undefined

    const saveProgress = () => {
      const formData = new FormData()
      formData.append('storyId', storyId)
      formData.append('chapterId', selectedChapterId)
      formData.append('scrollPercentage', String(Math.round(currentScrollPercentageRef.current)))

      return fetch('backend/SaveProgress.php', {
        method: 'POST',
        credentials: 'include',
        body: formData,
      }).catch((error) => {
        console.error('Failed to save progress:', error)
      })
    }
    const interval = setInterval(saveProgress, 5000)

    return () => {
      clearInterval(interval)
      saveProgress()
    }
  }, [storyId, selectedChapterId, isFirstStoryLoad, chapter, story])

  useEffect(() => {
  let active = true

  setUserRating(null)
  setAverageRating(null)
  setShowRatingSelector(false)
  setHoveredRating(0)
  setRatingError('')

  async function loadRating() {
    try {
      const result = await getStoryRating(storyId)

      if (!active) return

      setUserRating(result.userRating)
      setAverageRating(result.rating)
    } catch (error) {
      if (active) {
        setRatingError(error.message || 'Unable to load rating')
      }
    }
  }

  loadRating()

  return () => {
    active = false
  }
  }, [storyId])

  useEffect(() => {
    if (!showContents || contents !== null) return

    let active = true

    async function loadContents() {
      setContentsStatus('loading')
      try {
        const result = await getTableOfContents(storyId)
        if (!active) return
        setContents(result ?? [])
        setContentsStatus('ready')
      } catch {
        if (active) setContentsStatus('error')
      }
    }

    loadContents()
    return () => { active = false }
  }, [showContents, contents, storyId])

  const blocks = useMemo(() => readableBlocks(chapter?.chapterBody || ''), [chapter?.chapterBody])

  const chapters = story?.chapters ?? []
  const annotationsHidden = annotationVisibility.storyId === storyId
    ? annotationVisibility.hidden
    : readAnnotationsHidden(storyId)
  const currentAnnotationCheck = annotationCheck.story === story
    ? annotationCheck
    : { status: 'loading', hasAnnotations: false }
  const chapterIndex = chapters.findIndex((item) => item.chapterId === selectedChapterId)
  const hasPreviousChapter = chapterIndex > 0
  const hasNextChapter = chapterIndex >= 0 && chapterIndex < chapters.length - 1

  function goToPreviousChapter() {
    if (hasPreviousChapter) setSelectedChapterId(chapters[chapterIndex - 1].chapterId)
  }

  function goToNextChapter() {
    if (hasNextChapter) setSelectedChapterId(chapters[chapterIndex + 1].chapterId)
  }

  function toggleAnnotations() {
    const hidden = !annotationsHidden
    try {
      window.sessionStorage.setItem(`inkwell-annotations-hidden-${storyId}`, String(hidden))
    } catch {
      // The toggle still works for this page if session storage is unavailable.
    }
    setAnnotationVisibility({ storyId, hidden })
  }

  async function handleShare() {
    try {
      await copyTextToClipboard(window.location.href)
      navigate(`${location.pathname}${location.search}${location.hash}`, {
        replace: true,
        state: { flash: 'Copied story link!', flashType: 'success' },
      })
    } catch {
      navigate(`${location.pathname}${location.search}${location.hash}`, {
        replace: true,
        state: { flash: 'Could not copy story link', flashType: 'error' },
      })
    }
  }

  function handleAnnotationCreated() {
    setAnnotationCheck({ story, status: 'ready', hasAnnotations: true })
  }

  async function handleRatingSelect(rating) {
  if (ratingSubmitting) return

  setRatingSubmitting(true)
  setRatingError('')

  try {
    const result = await submitStoryRating(storyId, rating)

    setUserRating(result.userRating)
    setAverageRating(result.rating)
    setShowRatingSelector(false)
    setHoveredRating(0)
  } catch (error) {
    setRatingError(error.message || 'Unable to save rating')
  } finally {
    setRatingSubmitting(false)
  }
  }

  if (storyStatus === 'loading') {
    return <p className="mx-auto w-full max-w-4xl px-5 py-10 text-muted-foreground">Loading story…</p>
  }

  if (storyStatus === 'not-found') {
    return (
      <div className="mx-auto w-full max-w-4xl px-5 py-10">
        <h1 className="text-2xl">Story not found</h1>
        <Link to="/home" className="mt-4 inline-block text-sm font-semibold underline">Back to Feed</Link>
      </div>
    )
  }

  if (storyStatus === 'error') {
    return <p className="mx-auto w-full max-w-4xl px-5 py-10" role="alert">Could not load this story. Please try again.</p>
  }

  return (
    <div className="w-full pb-16">
      <div 
        aria-live="polite" 
        aria-atomic="true" 
        className="sr-only"
      >
        {scrollAnnouncementText}
      </div>
      
      <section className="border-b border-border bg-surface-purple">
        <div className="mx-auto max-w-3xl px-4 py-5">
          <Link to="/home" className="text-sm font-medium text-muted-foreground hover:text-foreground">
            ← Feed
          </Link>
          <div className="mt-4 flex gap-5">
            <button
              type="button"
              onClick={() => setCoverOpen(true)}
              aria-label={`View larger cover of ${story.storyTitle}`}
              className="flex-none rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <img
                src={story.coverUrl || placeholderCover}
                alt={`Cover of ${story.storyTitle}`}
                className="h-28 w-20 rounded-md object-cover"
              />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl leading-tight">{story.storyTitle}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {story.author
                  ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
                  : 'Unknown author'}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">{storyGenres(story).map(genre => <span key={genre} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">{genre}</span>)}</div>
              {story.description?.trim() && <p className="mt-2 text-sm leading-6 text-muted-foreground">{story.description.trim()}</p>}
              <p
  className="mt-2 text-sm"
  aria-label={
    averageRating == null
      ? 'Not yet rated'
      : `Rated ${averageRating} out of 5 stars`
  }
>
  <span aria-hidden="true">
    {averageRating == null ? '☆' : '★'}
  </span>{' '}
  {averageRating == null
    ? 'Not yet rated'
    : `${Number(averageRating).toFixed(1)} / 5`}

  <span className="ml-3 text-xs text-muted-foreground">
    {chapters.length}{' '}
    {chapters.length === 1 ? 'chapter' : 'chapters'}
  </span>
</p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
            <BookmarkButton storyId={storyId} />
            <button
              type="button"
              onClick={() => {
                setShowRatingSelector(prev => !prev)
                setHoveredRating(0)
                setRatingError('')
                }}
              disabled={ratingSubmitting}
              aria-expanded={showRatingSelector}
              aria-controls="story-rating-selector"
              className="rounded-md border border-border bg-card px-3 py-2 font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-60"
            >
              ★ Rate
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="rounded-md border border-border bg-card px-3 py-2 font-medium transition-all [@media(hover:hover)]:hover:bg-muted active:bg-muted active:brightness-95"
            >
              <svg aria-hidden="true" className="mr-1 inline-block h-4 w-4 align-[-3px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 16V4m0 0L7 9m5-5 5 5" />
                <path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />
              </svg>
              Share
            </button>
            <button
              type="button"
              onClick={toggleAnnotations}
              disabled={currentAnnotationCheck.status !== 'ready' || !currentAnnotationCheck.hasAnnotations}
              title={!currentAnnotationCheck.hasAnnotations && currentAnnotationCheck.status === 'ready' ? 'This story has no annotations' : undefined}
              aria-pressed={!annotationsHidden}
              className="rounded-md border border-border bg-card px-3 py-2 font-medium transition-all [@media(hover:hover)]:hover:bg-muted active:bg-muted active:brightness-95 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-card"
            >
              <svg aria-hidden="true" className="mr-1 inline-block h-4 w-4 align-[-3px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                {annotationsHidden ? (
                  <>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                ) : (
                  <>
                    <path d="m3 3 18 18" />
                    <path d="M10.6 5.2A10.7 10.7 0 0 1 12 5c6.5 0 10 7 10 7a16 16 0 0 1-3.1 3.8" />
                    <path d="M6.2 6.2C3.5 8.1 2 12 2 12s3.5 7 10 7c1.4 0 2.7-.3 3.8-.8" />
                  </>
                )}
              </svg>
              {annotationsHidden ? 'Show Annotations' : 'Hide Annotations'}
            </button>
            {currentAnnotationCheck.status === 'error' && (
              <span role="status" className="text-xs text-muted-foreground">Could not check story annotations.</span>
            )}
            <ReportButton
              key={storyId}
              storyId={storyId}
              initiallyReported={story.reported === true}
              onReported={() => navigate(`${location.pathname}${location.search}${location.hash}`, {
                replace: true,
                state: { flash: 'Thank you for your report. We will look at it as soon as we can!', flashType: 'success' },
              })}
            />
          </div>
          {showRatingSelector && (
  <div
    id="story-rating-selector"
    className="mt-3 rounded-lg border border-border bg-card p-4"
  >
    <p className="mb-2 text-sm font-medium">
      Rate this story
    </p>

    <div
      className="flex items-center gap-2"
      role="group"
      aria-label="Choose a rating from 1 to 5 stars"
      onMouseLeave={() => setHoveredRating(0)}
    >
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          disabled={ratingSubmitting}
          aria-label={`${star} ${star === 1 ? 'star' : 'stars'}`}
          aria-pressed={userRating === star}
          onMouseEnter={() => setHoveredRating(star)}
          onFocus={() => setHoveredRating(star)}
          onBlur={() => setHoveredRating(0)}
          onClick={() => handleRatingSelect(star)}
          className={`text-3xl transition-colors disabled:opacity-50 ${
            star <= (hoveredRating || userRating || 0)
              ? 'text-yellow-500'
              : 'text-muted-foreground'
          }`}
        >
          {star <= (hoveredRating || userRating || 0) ? '★' : '☆'}
        </button>
      ))}
    </div>

    {ratingSubmitting && (
      <p className="mt-2 text-xs text-muted-foreground">
        Saving rating...
      </p>
    )}
  </div>
)}

{ratingError && (
  <p className="mt-2 text-sm text-red-600" role="alert">
    {ratingError}
  </p>
)}
        </div>
      </section>

      {coverOpen && (
        <div
          role="presentation"
          onClick={() => setCoverOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-5"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Cover of ${story.storyTitle}`}
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-full max-w-full"
          >
            <button
              type="button"
              onClick={() => setCoverOpen(false)}
              aria-label="Close larger cover"
              className="absolute right-2 top-2 rounded-full bg-background px-3 py-1 text-xl text-foreground shadow-sm hover:bg-muted"
            >
              ×
            </button>
            <img
              src={story.coverUrl || placeholderCover}
              alt={`Cover of ${story.storyTitle}`}
              className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
            />
          </div>
        </div>
      )}

      <div className="mx-auto w-full max-w-3xl px-4 py-5">
        <section aria-label="Story chapter">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <button
              type="button"
              aria-expanded={showContents}
              aria-controls="story-contents"
              onClick={() => setShowContents((current) => !current)}
              className="justify-self-start rounded-md border border-border bg-surface-yellow px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              Contents
            </button>
            <span className="text-xs text-muted-foreground">
              {chapterIndex >= 0 ? `Ch. ${chapters[chapterIndex].chapterNum}: ${chapters[chapterIndex].chapterTitle || `Chapter ${chapters[chapterIndex].chapterNum}`}` : 'No chapter selected'}
            </span>
            <button
              type="button"
              aria-expanded={showReadingSettings}
              onClick={() => setShowReadingSettings((current) => !current)}
              className="justify-self-end rounded-md border border-border bg-surface-yellow px-3 py-2 text-xs font-medium hover:bg-muted"
            >
              Reading
            </button>
          </div>

          {showContents && (
            <nav id="story-contents" className="mt-4 overflow-hidden rounded-xl border border-border bg-surface-yellow" aria-label="Table of contents">
              <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">Table of Contents</h2>
              {contentsStatus === 'loading' && <p className="px-4 py-4 text-sm text-muted-foreground">Loading chapters…</p>}
              {contentsStatus === 'error' && <p className="px-4 py-4 text-sm" role="alert">Could not load the table of contents. Close and reopen it to try again.</p>}
              {contentsStatus === 'ready' && contents?.length === 0 && <p className="px-4 py-4 text-sm text-muted-foreground">No published chapters yet.</p>}
              {contentsStatus === 'ready' && contents?.map((item) => (
                <button
                  key={item.chapterId}
                  type="button"
                  aria-current={selectedChapterId === item.chapterId ? 'true' : undefined}
                  onClick={() => {
                    setSelectedChapterId(item.chapterId)
                    setShowContents(false)
                  }}
                  className="block w-full border-b border-border px-4 py-3 text-left text-sm last:border-b-0 hover:bg-muted aria-[current=true]:font-semibold"
                >
                  Ch. {item.chapterNum} <span className="ml-2">{item.chapterTitle || `Chapter ${item.chapterNum}`}</span>
                </button>
              ))}
            </nav>
          )}

          {showReadingSettings && (
            <div className="mt-4 space-y-4 rounded-lg border border-border bg-card p-4">
              <label className="flex items-center gap-4 text-sm">
                <span className="w-24 flex-none">Font size: {fontSize}px</span>
                <input type="range" min="13" max="22" value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} className="min-w-0 flex-1" />
              </label>
              <label className="flex items-center gap-4 text-sm">
                <span className="w-24 flex-none">Spacing: {lineSpacing.toFixed(1)}</span>
                <input type="range" min="1.4" max="2.2" step="0.1" value={lineSpacing} onChange={(event) => setLineSpacing(Number(event.target.value))} className="min-w-0 flex-1" />
              </label>
            </div>
          )}

          {chapters.length === 0 ? (
            <section className="mt-4 rounded-xl border border-border bg-card py-12 text-center">
              <h2 className="text-xl">No chapters available yet</h2>
              <p className="mt-2 text-sm text-muted-foreground">Check back when this author publishes a chapter.</p>
            </section>
          ) : (
            <div ref={chapterContentRef} className={`relative mt-4 rounded-xl border border-border bg-card p-5 sm:p-6 transition-all ${chapters.length > 1 ? 'px-16 sm:px-20' : ''} ${highlightScrollPosition ? 'ring-2 ring-blue-400' : ''}`}>
            {hasPreviousChapter && (
              <button
                type="button"
                aria-label="Previous chapter"
                title="Previous chapter"
                onClick={goToPreviousChapter}
                className="group absolute inset-y-0 left-0 flex w-12 items-center justify-center rounded-l-xl border-r border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground focus-visible:border-border focus-visible:bg-muted focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-14"
              >
                <span aria-hidden="true" className="text-2xl opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100">‹</span>
              </button>
            )}
            {hasNextChapter && (
              <button
                type="button"
                aria-label="Next chapter"
                title="Next chapter"
                onClick={goToNextChapter}
                className="group absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl border-l border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground focus-visible:border-border focus-visible:bg-muted focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-14"
              >
                <span aria-hidden="true" className="text-2xl opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100">›</span>
              </button>
            )}
            <h2 className="text-lg">Chapter {chapters[chapterIndex]?.chapterNum}: {chapters[chapterIndex]?.chapterTitle}</h2>
            {chapterStatus === 'loading' ? (
            <p className="mt-5 text-muted-foreground">Loading chapter…</p>
          ) : chapterStatus === 'error' ? (
            <p className="mt-5" role="alert">Could not load this chapter. Please try again.</p>
          ) : blocks.length === 0 ? (
            <p className="mt-5 text-muted-foreground">No chapter text available yet.</p>
          ) : (
          <AnnotatedChapter
            key={selectedChapterId}
            chapterId={selectedChapterId}
            blocks={blocks}
            fontSize={fontSize}
            lineSpacing={lineSpacing}
            label={chapter.chapterTitle || `Chapter ${chapter.chapterNum} text`}
            showAnnotations={!annotationsHidden}
            onAnnotationCreated={handleAnnotationCreated}
          />
          )}
            </div>
          )}

          {chapters.length > 1 && (
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={!hasPreviousChapter}
                onClick={goToPreviousChapter}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium disabled:opacity-40"
              >
                Previous
              </button>
              <span className="text-xs text-muted-foreground">{chapterIndex + 1} / {chapters.length}</span>
              <button
                type="button"
                disabled={!hasNextChapter}
                onClick={goToNextChapter}
                className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </section>
        <CommentSection storyId={storyId} />
      </div>

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          title="Back to top"
          aria-label="Scroll back to top of page"
          className="fixed bottom-5 right-5 z-40 rounded-full bg-primary p-3 text-primary-foreground shadow-lg hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-opacity"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 19V5m-7 7 7-7 7 7" />
          </svg>
        </button>
      )}
    </div>
  )
}
