import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { getChapter, getStory, getTableOfContents } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'
import { genreLabel, storyGenres } from '../lib/tagRepository.js'
import CommentSection from '../components/CommentSection.jsx'
import AnnotatedChapter from '../components/AnnotatedChapter.jsx'
import { getStoryRating, submitStoryRating } from '../lib/ratingRepository.js'
import BookmarkButton from '../components/BookmarkButton.jsx'
import ReportButton from '../components/ReportButton.jsx'
import { getAnnotations } from '../lib/annotationRepository.js'
import { searchInStory } from '../lib/storySearchRepository.js'
import { createReadingVisitTracker } from '../lib/readingVisitTracker.js'
import DefineMenu from '../components/DefineMenu.jsx'
import { useTranslation } from 'react-i18next'

// Retain the original chapter-wide text coordinates used by annotations.
// HR changes pages, but contributes no text or annotation offset of its own.
// Chapter images must use a durable HTTP(S) URL, never executable/data URLs.
function safeChapterImageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null
  // Use the browser's native link resolver rather than a caught URL-constructor
  // exception that silently removes the image from the reading model.
  const link = document.createElement('a')
  link.setAttribute('href', value.trim())
  return link.protocol === 'http:' || link.protocol === 'https:' ? link.href : null
}

function audioTime(seconds) {
  if (!Number.isFinite(seconds)) return '0:00'
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

function readablePages(html) {
  const parsed = new DOMParser().parseFromString(html || '', 'text/html')
  const pages = [[]]
  const chapterTexts = []
  let position = 0
  const appendImage = (element, startPosition) => {
    const src = safeChapterImageUrl(element.getAttribute('src'))
    if (!src) return
    pages[pages.length - 1].push({
      tag: 'img', text: '', src, alt: element.getAttribute('alt') || '', startPosition,
    })
  }

  for (const node of parsed.body.childNodes) {
    // An image is a content block in its own right, even with no textContent.
    // This includes the trailing, top-level IMG inserted by the story editor.
    if (node.nodeType === Node.ELEMENT_NODE && node.localName === 'img') {
      appendImage(node, position)
      continue
    }
    const raw = node.textContent || ''
    const text = raw.trim()
    const leading = raw.length - raw.trimStart().length
    const tag = node.nodeType === Node.ELEMENT_NODE ? node.localName : 'p'
    const events = []
    let offset = 0
    const walk = current => {
      if (current.nodeType === Node.TEXT_NODE) {
        offset += current.data.length
        return
      }
      if (current.nodeType === Node.ELEMENT_NODE) {
        if (current.localName === 'hr') {
          events.push({ type: 'break', offset })
          return
        }
        if (current.localName === 'img') {
          events.push({ type: 'image', offset, element: current })
          return
        }
      }
      current.childNodes.forEach(walk)
    }
    walk(node)
    let from = 0
    const appendText = to => {
      const start = Math.max(from, leading)
      const end = Math.min(to, leading + text.length)
      if (end > start) {
        pages[pages.length - 1].push({
          tag, text: raw.slice(start, end), startPosition: position + start - leading,
        })
      }
    }
    events.forEach(event => {
      appendText(event.offset)
      if (event.type === 'break') pages.push([])
      else appendImage(event.element, position + Math.max(0, event.offset - leading))
      from = event.offset
    })
    appendText(raw.length)
    if (text) {
      chapterTexts.push(text)
      position += text.length + 1
    }
  }
  return { pages, fullText: chapterTexts.join('\n') }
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

async function saveReadingProgress(snapshot, keepalive = false) {
  // Visit registration establishes the chapter's tracked reader population.
  // Preserve bookmark saving even when analytics is temporarily unavailable.
  await snapshot.visitPromise
  const formData = new FormData()
  formData.append('storyId', snapshot.storyId)
  formData.append('chapterId', snapshot.chapterId)
  formData.append('scrollPercentage', snapshot.scrollPercentage.toFixed(2))

  const response = await fetch('backend/SaveProgress.php', {
    method: 'POST',
    credentials: 'include',
    keepalive,
    body: formData,
  })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new Error(data?.error || 'Unable to save reading progress')
  }
}

export default function StoryView() {
  const { t } = useTranslation()
  const { storyId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const returnTo = location.state?.returnTo === '/following' ? '/following' : '/home'
  const returnLabel = t(returnTo === '/following' ? 'navigation.following' : 'navigation.feed')
  const [story, setStory] = useState(null)
  const [storyStatus, setStoryStatus] = useState('loading')
  const [coverOpen, setCoverOpen] = useState(false)
  const [selectedChapterId, setSelectedChapterId] = useState(null)
  const [chapter, setChapter] = useState(null)
  const [chapterStatus, setChapterStatus] = useState('ready')
  const [audioOpen, setAudioOpen] = useState(false)
  const [audioMessage, setAudioMessage] = useState('')
  const [audioPlaying, setAudioPlaying] = useState(false)
  const [audioDuration, setAudioDuration] = useState(0)
  const [audioPosition, setAudioPosition] = useState(0)
  const audioRef = useRef(null)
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

  const [currentScrollPercentage, setCurrentScrollPercentage] = useState(0)
  const [savedProgress, setSavedProgress] = useState({
    chapterId: null,
    scrollPercentage: null,
  })
  const [isFirstStoryLoad, setIsFirstStoryLoad] = useState(true)
  const [progressLoadedFor, setProgressLoadedFor] = useState(null)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [highlightScrollPosition, setHighlightScrollPosition] = useState(false)
  const [scrollAnnouncementText, setScrollAnnouncementText] = useState('')
  const [lastRestoredChapterId, setLastRestoredChapterId] = useState(null)
  const [pageSelection, setPageSelection] = useState({ chapterId: null, index: 0 })
  const [showStorySearch, setShowStorySearch] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchStatus, setSearchStatus] = useState('idle')
  const [searchError, setSearchError] = useState('')
  const [searchMatches, setSearchMatches] = useState([])
  const [activeSearchIndex, setActiveSearchIndex] = useState(-1)
  const searchRequestRef = useRef(0)
  const reading = useMemo(() => readablePages(
    chapter?.chapterId === selectedChapterId ? chapter?.chapterBody || '' : ''
  ), [chapter?.chapterBody, chapter?.chapterId, selectedChapterId])
  const pageCount = reading.pages.length
  const pageIndex = pageSelection.chapterId === selectedChapterId
    ? Math.max(0, Math.min(pageSelection.index, pageCount - 1)) : 0
  const blocks = reading.pages[pageIndex]
  const chapters = story?.chapters ?? []
  const overallReadingPercentage = pageCount > 0
    ? Math.max(0, Math.min(100, ((pageIndex + currentScrollPercentage / 100) / pageCount) * 100))
    : 0
  const progressSnapshotRef = useRef(null)
  const completionSaveRef = useRef(null)
  const readingVisitRef = useRef(null)

  useEffect(() => {
    if (progressLoadedFor !== storyId || isFirstStoryLoad || storyStatus !== 'ready'
      || Number(story?.storyId) !== Number(storyId) || chapterStatus !== 'ready'
      || chapter?.chapterId !== selectedChapterId || selectedChapterId === null
      || !story.chapters.some(item => item.chapterId === selectedChapterId)) return

    readingVisitRef.current ??= createReadingVisitTracker()
    readingVisitRef.current.enter(storyId, selectedChapterId)
  }, [progressLoadedFor, isFirstStoryLoad, storyStatus, story, storyId,
    chapterStatus, chapter?.chapterId, selectedChapterId])

  useEffect(() => {
    progressSnapshotRef.current = {
      storyId,
      chapterId: selectedChapterId,
      scrollPercentage: overallReadingPercentage,
      visitPromise: readingVisitRef.current?.promise,
      canSave: selectedChapterId !== null
        && progressLoadedFor === storyId
        && Number(story?.storyId) === Number(storyId)
        && chapter?.chapterId === selectedChapterId
        && chapterStatus === 'ready'
        && !isFirstStoryLoad,
    }
  }, [storyId, selectedChapterId, overallReadingPercentage, chapter?.chapterId,
    chapterStatus, isFirstStoryLoad, progressLoadedFor, story?.storyId])

  function clearSearch() {
    searchRequestRef.current += 1
    setSearchQuery('')
    setSearchStatus('idle')
    setSearchError('')
    setSearchMatches([])
    setActiveSearchIndex(-1)
  }

  function toggleStorySearch() {
    if (showStorySearch) {
      clearSearch()
      setShowStorySearch(false)
    } else {
      setShowStorySearch(true)
      window.requestAnimationFrame(() => document.getElementById('story-search')?.focus())
    }
  }

  useEffect(() => {
    const query = searchQuery.trim()
    const request = ++searchRequestRef.current
    setSearchMatches([])
    setActiveSearchIndex(-1)
    setSearchError('')
    if (!query) {
      setSearchStatus('idle')
      return undefined
    }
    if (query.length >= 1000) {
      setSearchStatus('error')
      setSearchError(t('storyView.searchTooLong'))
      return undefined
    }
    setSearchStatus('loading')
    const timer = window.setTimeout(async () => {
      try {
        const result = await searchInStory(storyId, query)
        if (request !== searchRequestRef.current) return
        setSearchMatches(result.matches)
        setActiveSearchIndex(result.matches.length ? 0 : -1)
        setSearchStatus('ready')
        if (result.matches.length) setSelectedChapterId(result.matches[0].chapterId)
      } catch (error) {
        if (request !== searchRequestRef.current) return
        setSearchStatus('error')
        setSearchError(error.message || t('storyView.searchError'))
      }
    }, 250)
    return () => window.clearTimeout(timer)
  }, [searchQuery, storyId, t])

  function activateSearchMatch(index) {
    setActiveSearchIndex(index)
    setSelectedChapterId(searchMatches[index].chapterId)
  }

  useEffect(() => {
    const match = searchMatches[activeSearchIndex]
    if (!match || !story?.chapters?.some((item) => item.chapterId === match.chapterId)) return
    if (selectedChapterId !== match.chapterId) return
    if (chapterStatus !== 'ready' || chapter?.chapterId !== match.chapterId) return
    const targetPage = reading.pages.findIndex((page) => page.some((block) =>
      match.startPosition < block.startPosition + block.text.length && match.endPosition > block.startPosition
    ))
    if (targetPage < 0) return
    if (pageIndex !== targetPage) {
      const frame = window.requestAnimationFrame(() => {
        setPageSelection({ chapterId: match.chapterId, index: targetPage })
      })
      return () => window.cancelAnimationFrame(frame)
    }
    const frame = window.requestAnimationFrame(() => {
      const mark = document.querySelector('#story-reading-page [data-search-active="true"]')
      mark?.focus({ preventScroll: true })
      mark?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [activeSearchIndex, searchMatches, story, selectedChapterId, chapterStatus, chapter, reading, pageIndex])

  function showPage(index) {
    setPageSelection({ chapterId: selectedChapterId, index })
    setCurrentScrollPercentage(0)
    setHighlightScrollPosition(false)
    window.getSelection()?.removeAllRanges()
    window.requestAnimationFrame(() => {
      document.getElementById('story-reading-page')?.scrollIntoView({ block: 'start' })
    })
  }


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
      clearSearch()
      setShowStorySearch(false)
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
      setLastRestoredChapterId(null)

      try {
        const result = await getStory(storyId)
        if (!active) return

        if (!result) {
          setStoryStatus('not-found')
          return
        }

        setStory(result)
        setSelectedChapterId(result.chapters[0]?.chapterId ?? null)
        setStoryStatus('ready')
      } catch {
        if (active) setStoryStatus('error')
      }
    }

    loadStory()
    return () => { active = false }
  }, [storyId])

  useEffect(() => {
    let active = true

    async function loadProgress() {
      try {
        const response = await fetch(`backend/GetProgress.php?storyId=${encodeURIComponent(storyId)}`, {
          credentials: 'include',
          cache: 'no-store',
        })
        if (!active) return

        const data = await response.json()
        if (!active) return

        if (data.success && data.storyId === Number(storyId)) {
          setSavedProgress({
            chapterId: data.chapterId,
            scrollPercentage: data.scrollPercentage,
          })
        }
      } catch (error) {
        console.error('Failed to load reading progress:', error)
      } finally {
        if (active) setProgressLoadedFor(storyId)
      }
    }

    loadProgress()
    return () => { active = false }
  }, [storyId])

  useEffect(() => {
    if (progressLoadedFor === storyId && isFirstStoryLoad && savedProgress.chapterId
      && savedProgress.chapterId !== selectedChapterId
      && story?.chapters.some(item => item.chapterId === savedProgress.chapterId)) {
      setSelectedChapterId(savedProgress.chapterId)
      setLastRestoredChapterId(savedProgress.chapterId)
    }
  }, [savedProgress.chapterId, story, isFirstStoryLoad, progressLoadedFor, storyId, selectedChapterId])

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
    setCurrentScrollPercentage(0)
    audioRef.current?.pause()
    setAudioOpen(false)
    setAudioMessage('')
    setAudioPlaying(false)
    setAudioDuration(0)
    setAudioPosition(0)
  }, [selectedChapterId])

  useEffect(() => {
    if (!audioMessage) return undefined
    const timer = window.setTimeout(() => setAudioMessage(''), 5000)
    return () => window.clearTimeout(timer)
  }, [audioMessage])

  useEffect(() => {
    if (progressLoadedFor !== storyId) return undefined
    if (chapter?.chapterId === selectedChapterId && chapter && isFirstStoryLoad && savedProgress.chapterId === selectedChapterId && savedProgress.scrollPercentage !== undefined && savedProgress.scrollPercentage !== null) {
      const overall = Math.max(0, Math.min(100, savedProgress.scrollPercentage || 0))
      const restoredPage = Math.min(pageCount - 1, Math.floor(overall / 100 * pageCount))
      const localPercentage = overall === 100 ? 100 : (overall / 100 * pageCount - restoredPage) * 100
      setPageSelection({ chapterId: selectedChapterId, index: restoredPage })
      // Use a longer delay to ensure DOM is fully rendered
      const restoreTimer = setTimeout(() => {
        const scrollHeight = document.documentElement.scrollHeight - window.innerHeight
        const clampedPercentage = localPercentage
        const scrollTop = scrollHeight > 0 ? (clampedPercentage / 100) * scrollHeight : 0
        window.scrollTo({ top: scrollTop, behavior: 'smooth' })
        
        setHighlightScrollPosition(true)
        const timer = setTimeout(() => {
          setHighlightScrollPosition(false)
        }, 2000)
        
        setScrollAnnouncementText(t('storyView.scrolledThroughChapter', { percent: Math.round(clampedPercentage) }))
        setTimeout(() => setScrollAnnouncementText(''), 1000)
        
        setIsFirstStoryLoad(false)
        return () => clearTimeout(timer)
      }, 300)
      return () => clearTimeout(restoreTimer)
    } else if (chapter?.chapterId === selectedChapterId && chapter && isFirstStoryLoad
      && (!savedProgress.chapterId || savedProgress.scrollPercentage == null
        || !story?.chapters.some(item => item.chapterId === savedProgress.chapterId))) {
      setIsFirstStoryLoad(false)
    }
  }, [chapter, savedProgress.scrollPercentage, isFirstStoryLoad, selectedChapterId,
    savedProgress.chapterId, pageCount, progressLoadedFor, storyId, story, t])

  useEffect(() => {
    function handleOrientationChange() {
      if (chapter && savedProgress.scrollPercentage !== undefined) {
        setTimeout(() => {
          const scrollHeight = document.documentElement.scrollHeight - window.innerHeight
          const clampedPercentage = currentScrollPercentage
          const scrollTop = scrollHeight > 0 ? (clampedPercentage / 100) * scrollHeight : 0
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
  }, [chapter, currentScrollPercentage])

  useEffect(() => {
    function handleScroll() {
      const scrollTop = window.scrollY
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight
      const scrollPercent = scrollHeight > 0 ? (scrollTop / scrollHeight) * 100 : 0
      setCurrentScrollPercentage(scrollPercent)
      setShowBackToTop(scrollTop > 500)
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  useEffect(() => {
    const interval = setInterval(() => {
      const snapshot = progressSnapshotRef.current
      if (!snapshot?.canSave) return
      saveReadingProgress(snapshot).catch((error) => {
        console.error('Failed to save progress:', error)
      })
    }, 5000)

    return () => {
      clearInterval(interval)
      const snapshot = progressSnapshotRef.current
      if (snapshot?.canSave) {
        saveReadingProgress(snapshot, true).catch((error) => {
          console.error('Failed to save progress:', error)
        })
      }
    }
  }, [])

  useEffect(() => {
    const snapshot = progressSnapshotRef.current
    const completionKey = snapshot?.canSave
      ? `${storyId}:${selectedChapterId}`
      : null

    if (!completionKey || overallReadingPercentage < 90
      || completionSaveRef.current === completionKey) {
      return
    }

    completionSaveRef.current = completionKey
    saveReadingProgress(snapshot).catch((error) => {
      completionSaveRef.current = null
      console.error('Failed to record story completion:', error)
    })
  }, [overallReadingPercentage, selectedChapterId, storyId,
    chapterStatus, isFirstStoryLoad, chapter?.chapterId])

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
        setRatingError(error.message || t('storyView.loadRatingError'))
      }
    }
  }

  loadRating()

  return () => {
    active = false
  }
  }, [storyId, t])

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


  const hasStoryAudio = chapters.some((item) => item.hasAudio) || Boolean(chapter?.audioUrl)
  const annotationsHidden = annotationVisibility.storyId === storyId
    ? annotationVisibility.hidden
    : readAnnotationsHidden(storyId)
  const currentAnnotationCheck = annotationCheck.story === story
    ? annotationCheck
    : { status: 'loading', hasAnnotations: false }
  const chapterIndex = chapters.findIndex((item) => item.chapterId === selectedChapterId)
  const visibleSearchMatches = searchMatches
    .map((match, index) => ({ ...match, index }))
    .filter((match) => match.chapterId === selectedChapterId)
  const hasPreviousChapter = pageIndex > 0 || chapterIndex > 0
  const hasNextChapter = pageIndex < pageCount - 1 || (chapterIndex >= 0 && chapterIndex < chapters.length - 1)

  function goToPreviousChapter() {
    if (chapterStatus !== 'ready') return
    if (pageIndex > 0) showPage(pageIndex - 1)
    else if (chapterIndex > 0) {
      const id = chapters[chapterIndex - 1].chapterId
      setPageSelection({ chapterId: id, index: Number.MAX_SAFE_INTEGER })
      setSelectedChapterId(id)
    }
  }

  function goToNextChapter() {
    if (chapterStatus !== 'ready') return
    if (pageIndex < pageCount - 1) showPage(pageIndex + 1)
    else if (chapterIndex >= 0 && chapterIndex < chapters.length - 1) {
      const id = chapters[chapterIndex + 1].chapterId
      setPageSelection({ chapterId: id, index: 0 })
      setSelectedChapterId(id)
    }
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
        state: { flash: t('storyView.copiedLink'), flashType: 'success' },
      })
    } catch {
      navigate(`${location.pathname}${location.search}${location.hash}`, {
        replace: true,
        state: { flash: t('storyView.copyLinkError'), flashType: 'error' },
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
    setRatingError(error.message || t('storyView.saveRatingError'))
  } finally {
    setRatingSubmitting(false)
  }
  }

  if (storyStatus === 'loading') {
    return <p className="mx-auto w-full max-w-4xl px-5 py-10 text-muted-foreground">{t('storyView.loadingStory')}</p>
  }

  if (storyStatus === 'not-found') {
    return (
      <div className="mx-auto w-full max-w-4xl px-5 py-10">
        <h1 className="text-2xl">{t('storyView.storyNotFound')}</h1>
        <Link to={returnTo} className="mt-4 inline-block text-sm font-semibold underline">{t('storyView.backTo')}{returnLabel}</Link>
      </div>
    )
  }

  if (storyStatus === 'error') {
    return <p className="mx-auto w-full max-w-4xl px-5 py-10" role="alert">{t('storyView.couldNotLoadThisStoryPleaseTryAgain')}</p>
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
          <Link to={returnTo} className="text-sm font-medium text-muted-foreground hover:text-foreground">
            ← {returnLabel}
          </Link>
          <div className="mt-4 flex gap-5">
            <button
              type="button"
              onClick={() => setCoverOpen(true)}
              aria-label={t('storyView.largerCover', { title: story.storyTitle })}
              className="flex-none rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <img
                src={story.coverUrl || placeholderCover}
                alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
                className="h-28 w-20 rounded-md object-cover"
              />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl leading-tight">{story.storyTitle}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {story.author
                  ? <Link to={`/profile/${encodeURIComponent(story.author)}`} className="hover:text-foreground">{story.author}</Link>
                  : t('common.unknownAuthor')}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">{storyGenres(story).map(genre => <span key={genre} className="rounded-md bg-secondary px-2 py-1 text-xs font-medium text-secondary-foreground">{genreLabel(genre, t)}</span>)}</div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{story.description?.trim() || t('common.notAvailable')}</p>
              <p
  className="mt-2 text-sm"
  aria-label={
    averageRating == null
      ? t('storyView.notYetRated')
      : t('storyView.ratedStars', { rating: averageRating })
  }
>
  <span aria-hidden="true">
    {averageRating == null ? '☆' : '★'}
  </span>{' '}
  {averageRating == null
    ? t('storyView.notYetRated')
    : `${Number(averageRating).toFixed(1)} / 5`}

  <span className="ml-3 text-xs text-muted-foreground">
    {t('storyFeedPage.chapterCount', { count: chapters.length })}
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
            >{t('storyView.rate')}</button>
            <button
              type="button"
              onClick={handleShare}
              className="rounded-md border border-border bg-card px-3 py-2 font-medium transition-all [@media(hover:hover)]:hover:bg-muted active:bg-muted active:brightness-95"
            >
              <svg aria-hidden="true" className="mr-1 inline-block h-4 w-4 align-[-3px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 16V4m0 0L7 9m5-5 5 5" />
                <path d="M5 13v6a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-6" />
              </svg>{t('storyView.share')}</button>
            <button
              type="button"
              onClick={toggleAnnotations}
              disabled={currentAnnotationCheck.status !== 'ready' || !currentAnnotationCheck.hasAnnotations}
              title={!currentAnnotationCheck.hasAnnotations && currentAnnotationCheck.status === 'ready' ? t('storyView.noAnnotations') : undefined}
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
              {t(annotationsHidden ? 'storyView.showAnnotations' : 'storyView.hideAnnotations')}
            </button>
            {currentAnnotationCheck.status === 'error' && (
              <span role="status" className="text-xs text-muted-foreground">{t('storyView.couldNotCheckStoryAnnotations')}</span>
            )}
            <ReportButton
              key={storyId}
              storyId={storyId}
              initiallyReported={story.reported === true}
              onReported={() => navigate(`${location.pathname}${location.search}${location.hash}`, {
                replace: true,
                state: { flash: t('storyView.reportThanks'), flashType: 'success' },
              })}
            />
          </div>
          {showRatingSelector && (
  <div
    id="story-rating-selector"
    className="mt-3 rounded-lg border border-border bg-card p-4"
  >
    <p className="mb-2 text-sm font-medium">{t('storyView.rateThisStory')}</p>

    <div
      className="flex items-center gap-2"
      role="group"
      aria-label={t('storyView.chooseARatingFrom1To5Stars')}
      onMouseLeave={() => setHoveredRating(0)}
    >
      {[1, 2, 3, 4, 5].map(star => (
        <button
          key={star}
          type="button"
          disabled={ratingSubmitting}
          aria-label={t('storyView.ratingStars', { count: star })}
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
      <p className="mt-2 text-xs text-muted-foreground">{t('storyView.savingRating')}</p>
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
            aria-label={t('storyFeedPage.coverOf', { title: story.storyTitle })}
            onClick={(event) => event.stopPropagation()}
            className="relative max-h-full max-w-full"
          >
            <button
              type="button"
              onClick={() => setCoverOpen(false)}
              aria-label={t('storyView.closeLargerCover')}
              className="absolute right-2 top-2 rounded-full bg-background px-3 py-1 text-xl text-foreground shadow-sm hover:bg-muted"
            >
              ×
            </button>
            <img
              src={story.coverUrl || placeholderCover}
              alt={t('storyFeedPage.coverOf', { title: story.storyTitle })}
              className="max-h-[85vh] max-w-[90vw] rounded-lg object-contain"
            />
          </div>
        </div>
      )}

      <div className="mx-auto w-full max-w-3xl px-4 py-5">
        <section aria-label={t('storyView.storyChapter')}>
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <button
              type="button"
              aria-expanded={showContents}
              aria-controls="story-contents"
              onClick={() => setShowContents((current) => !current)}
              className="justify-self-start rounded-md border border-border bg-surface-yellow px-3 py-2 text-xs font-medium hover:bg-muted"
            >{t('storyView.contents')}</button>
            <span className="text-xs text-muted-foreground">
              {chapterIndex >= 0 ? t('storyView.chapterSummary', {
                number: chapters[chapterIndex].chapterNum,
                title: chapters[chapterIndex].chapterTitle || t('editor.chapterNumber', { count: chapters[chapterIndex].chapterNum }),
              }) : t('storyView.noChapterSelected')}
            </span>
            <div className="flex justify-self-end gap-2">
              {chapters.length > 0 && (
                <button
                  type="button"
                  aria-label={t(showStorySearch ? 'storyView.closeStorySearch' : 'storyView.searchThisStory')}
                  aria-expanded={showStorySearch}
                  aria-controls="story-search-panel"
                  onClick={toggleStorySearch}
                  className="flex min-h-9 min-w-9 items-center justify-center rounded-md border border-border bg-surface-yellow text-foreground hover:bg-muted"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
                    <circle cx="10.8" cy="10.8" r="6.8" />
                    <path d="m16 16 4.5 4.5" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                aria-expanded={showReadingSettings}
                onClick={() => setShowReadingSettings((current) => !current)}
                className="rounded-md border border-border bg-surface-yellow px-3 py-2 text-xs font-medium hover:bg-muted"
              >{t('storyView.reading')}</button>
            </div>
          </div>

          {chapters.length > 0 && showStorySearch && (
            <div id="story-search-panel" className="mt-4">
              <div role="search" aria-label={t('storyView.searchThisStory')}>
                <label htmlFor="story-search" className="mb-1 block text-sm font-medium">{t('storyView.searchThisStory')}</label>
                <div className="flex gap-2">
                  <input
                    id="story-search"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => {
                      searchRequestRef.current += 1
                      setSearchQuery(event.target.value)
                      setSearchMatches([])
                      setActiveSearchIndex(-1)
                      setSearchStatus('idle')
                      setSearchError('')
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') clearSearch()
                    }}
                    placeholder={t('storyView.findAWordOrPhrase')}
                    className="min-w-0 w-full flex-1 rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  />
                  {searchQuery && (
                    <button type="button" onClick={clearSearch} className="min-h-10 rounded-md border border-border px-3 py-2 text-sm hover:bg-muted" aria-label={t('storyView.clearStorySearch')}>{t('storyView.clear')}</button>
                  )}
                </div>
              </div>
              <div className="mt-2 flex min-h-10 items-center justify-between gap-2 text-sm" aria-live="polite">
                <span className={`min-w-0 ${searchStatus === 'error' ? 'text-red-700' : 'text-muted-foreground'}`} role={searchStatus === 'error' ? 'alert' : undefined}>
                  {searchStatus === 'loading' && t('common.searching')}
                  {searchStatus === 'error' && searchError}
                  {searchStatus === 'ready' && (searchMatches.length === 0 ? t('storyView.notFound') : t('storyView.searchResults', { count: searchMatches.length, current: activeSearchIndex + 1 }))}
                </span>
                <div className={`flex shrink-0 gap-2 ${searchMatches.length === 0 ? 'invisible' : ''}`} aria-hidden={searchMatches.length === 0}>
                    <button type="button" disabled={searchMatches.length === 0} onClick={() => activateSearchMatch((activeSearchIndex - 1 + searchMatches.length) % searchMatches.length)} className="min-h-10 rounded-md border border-border px-3 py-2 hover:bg-muted" aria-label={t('storyView.previousSearchResult')}>{t('storyView.previous')}</button>
                    <button type="button" disabled={searchMatches.length === 0} onClick={() => activateSearchMatch((activeSearchIndex + 1) % searchMatches.length)} className="min-h-10 rounded-md border border-border px-3 py-2 hover:bg-muted" aria-label={t('storyView.nextSearchResult')}>{t('storyView.next')}</button>
                </div>
              </div>
            </div>
          )}

          {showContents && (
            <nav id="story-contents" className="mt-4 overflow-hidden rounded-xl border border-border bg-surface-yellow" aria-label={t('storyView.tableOfContents')}>
              <h2 className="border-b border-border px-4 py-3 text-sm font-semibold">{t('storyView.tableOfContents2')}</h2>
              {contentsStatus === 'loading' && <p className="px-4 py-4 text-sm text-muted-foreground">{t('editor.loadingChapters')}</p>}
              {contentsStatus === 'error' && <p className="px-4 py-4 text-sm" role="alert">{t('storyView.couldNotLoadTheTableOfContentsClose')}</p>}
              {contentsStatus === 'ready' && contents?.length === 0 && <p className="px-4 py-4 text-sm text-muted-foreground">{t('statistics.noPublishedChaptersYet')}</p>}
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
                >{t('storyView.ch')}{item.chapterNum} <span className="ml-2">{item.chapterTitle || t('editor.chapterNumber', { count: item.chapterNum })}</span>
                </button>
              ))}
            </nav>
          )}

          {showReadingSettings && (
            <div className="mt-4 space-y-4 rounded-lg border border-border bg-card p-4">
              <label className="flex items-center gap-4 text-sm">
                <span className="w-24 flex-none">{t('storyView.fontSize')}{fontSize}{t('storyView.px')}</span>
                <input type="range" min="13" max="22" value={fontSize} onChange={(event) => setFontSize(Number(event.target.value))} className="min-w-0 flex-1" />
              </label>
              <label className="flex items-center gap-4 text-sm">
                <span className="w-24 flex-none">{t('storyView.spacing')}{lineSpacing.toFixed(1)}</span>
                <input type="range" min="1.4" max="2.2" step="0.1" value={lineSpacing} onChange={(event) => setLineSpacing(Number(event.target.value))} className="min-w-0 flex-1" />
              </label>
            </div>
          )}

          {chapters.length === 0 ? (
            <section className="mt-4 rounded-xl border border-border bg-card py-12 text-center">
              <h2 className="text-xl">{t('storyView.noChaptersAvailableYet')}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{t('storyView.checkBackWhenThisAuthorPublishesAChapter')}</p>
            </section>
          ) : (
            <div id="story-reading-page" className={`relative mt-4 rounded-xl border border-border bg-card p-5 sm:p-6 transition-all ${chapters.length > 1 || pageCount > 1 ? 'px-16 sm:px-20' : ''} ${highlightScrollPosition ? 'ring-2 ring-blue-400' : ''}`}>
              <DefineMenu containerId="story-reading-page" />
            {hasPreviousChapter && (
              <button
                type="button"
                aria-label={t(pageIndex > 0 ? 'storyView.previousPage' : 'storyView.previousChapter')}
                title={t(pageIndex > 0 ? 'storyView.previousPage' : 'storyView.previousChapter')}
                onClick={goToPreviousChapter}
                disabled={chapterStatus !== 'ready'}
                className="group absolute inset-y-0 left-0 flex w-12 items-center justify-center rounded-l-xl border-r border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground focus-visible:border-border focus-visible:bg-muted focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-14"
              >
                <span aria-hidden="true" className="text-2xl opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100">{t('storyView.text')}</span>
              </button>
            )}
            {hasNextChapter && (
              <button
                type="button"
                aria-label={t(pageIndex < pageCount - 1 ? 'storyView.nextPage' : 'storyView.nextChapter')}
                title={t(pageIndex < pageCount - 1 ? 'storyView.nextPage' : 'storyView.nextChapter')}
                onClick={goToNextChapter}
                disabled={chapterStatus !== 'ready'}
                className="group absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl border-l border-transparent text-muted-foreground hover:border-border hover:bg-muted hover:text-foreground focus-visible:border-border focus-visible:bg-muted focus-visible:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-14"
              >
                <span aria-hidden="true" className="text-2xl opacity-50 group-hover:opacity-100 group-focus-visible:opacity-100">{t('storyView.text2')}</span>
              </button>
            )}
            <div className="flex items-start justify-between gap-3">
              <h2 className="min-w-0 text-lg">{t('storyView.chapter')}{chapters[chapterIndex]?.chapterNum}: {chapters[chapterIndex]?.chapterTitle}</h2>
              {chapterStatus === 'ready' && hasStoryAudio && (
                <button
                  type="button"
                  aria-label={t(chapter?.audioUrl ? (audioOpen ? 'storyView.closeAudio' : 'storyView.listenAudio') : 'storyView.audioUnavailable')}
                  aria-expanded={chapter?.audioUrl ? audioOpen : undefined}
                  aria-controls={chapter?.audioUrl ? 'chapter-audio-player' : undefined}
                  onClick={() => {
                    if (!chapter?.audioUrl) {
                      setAudioMessage(t('storyView.audioNotAvailable'))
                    } else if (audioOpen) {
                      audioRef.current?.pause()
                      setAudioOpen(false)
                    } else {
                      setAudioMessage('')
                      setAudioOpen(true)
                    }
                  }}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface-yellow text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
                    <path d="M11 5 6 9H3v6h3l5 4V5Z" />
                    {chapter?.audioUrl ? <><path d="M15 9a4 4 0 0 1 0 6" /><path d="M17.5 6.5a7.5 7.5 0 0 1 0 11" /></> : <><path d="m15 9 5 6" /><path d="m20 9-5 6" /></>}
                  </svg>
                </button>
              )}
            </div>
            {pageCount > 1 && <p className="mt-1 text-xs text-muted-foreground" aria-live="polite">{t('storyView.page')}{pageIndex + 1}{t('storyView.of')}{pageCount}</p>}
            {audioMessage && <p className="mt-2 text-sm text-muted-foreground" role="status">{audioMessage}</p>}
            {audioOpen && chapterStatus === 'ready' && chapter?.audioUrl && (
              <div id="chapter-audio-player" role="group" aria-label={t('storyView.chapterAudioControls')} className="mt-3 max-w-full rounded-lg border border-border bg-surface-yellow p-3 sm:p-4">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={t(audioPlaying ? 'storyView.pauseAudio' : 'storyView.playAudio')}
                    onClick={() => {
                      if (audioPlaying) audioRef.current?.pause()
                      else audioRef.current?.play().catch(() => setAudioMessage(t('storyView.audioPlayError')))
                    }}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    {audioPlaying ? (
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4"><path d="M6 4h4v16H6zm8 0h4v16h-4z" /></svg>
                    ) : (
                      <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4"><path d="m7 4 13 8-13 8V4Z" /></svg>
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <input
                      type="range"
                      aria-label={t('storyView.audioPosition')}
                      min="0"
                      max={audioDuration || 1}
                      step="0.1"
                      value={audioPosition}
                      onChange={(event) => {
                        const position = Number(event.target.value)
                        if (audioRef.current) audioRef.current.currentTime = position
                        setAudioPosition(position)
                      }}
                      className="block w-full accent-primary"
                    />
                    <div className="mt-0.5 flex justify-between text-xs tabular-nums text-muted-foreground">
                      <span>{audioTime(audioPosition)}</span><span>{audioTime(audioDuration)}</span>
                    </div>
                  </div>
                </div>
                <audio
                  ref={audioRef}
                  key={chapter.chapterId}
                  preload="metadata"
                  src={chapter.audioUrl}
                  onLoadedMetadata={(event) => setAudioDuration(event.currentTarget.duration)}
                  onTimeUpdate={(event) => setAudioPosition(event.currentTarget.currentTime)}
                  onPlay={() => setAudioPlaying(true)}
                  onPause={() => setAudioPlaying(false)}
                  onEnded={() => setAudioPlaying(false)}
                  onError={() => setAudioMessage(t('storyView.audioPlayError'))}
                />
              </div>
            )}
            {chapterStatus === 'loading' ? (
            <p className="mt-5 text-muted-foreground">{t('storyView.loadingChapter')}</p>
          ) : chapterStatus === 'error' ? (
            <p className="mt-5" role="alert">{t('storyView.couldNotLoadThisChapterPleaseTryAgain')}</p>
          ) : blocks.length === 0 ? (
            <p className="mt-5 text-muted-foreground">{t('storyView.noTextOnThisPage')}</p>
          ) : (
          <AnnotatedChapter
            key={`${selectedChapterId}:${pageIndex}`}
            chapterText={reading.fullText}
            chapterId={selectedChapterId}
            blocks={blocks}
            fontSize={fontSize}
            lineSpacing={lineSpacing}
            label={chapter.chapterTitle || t('storyView.chapterTextLabel', { number: chapter.chapterNum })}
            showAnnotations={!annotationsHidden}
            onAnnotationCreated={handleAnnotationCreated}
            searchMatches={visibleSearchMatches}
            activeSearchMatchIndex={activeSearchIndex}
          />
          )}
            </div>
          )}

          {(chapters.length > 1 || pageCount > 1) && (
            <div className="mt-5 flex items-center justify-between gap-3">
              <button
                type="button"
                disabled={!hasPreviousChapter || chapterStatus !== 'ready'}
                onClick={goToPreviousChapter}
                className="rounded-md border border-border px-4 py-2 text-sm font-medium disabled:opacity-40"
              >{t('storyView.previous')}</button>
              <span className="text-xs text-muted-foreground">{t('storyView.chapter')}{chapterIndex + 1}{t('storyView.text3')}{chapters.length}{t('storyView.page2')}{pageIndex + 1}{t('storyView.text3')}{pageCount}</span>
              <button
                type="button"
                disabled={!hasNextChapter || chapterStatus !== 'ready'}
                onClick={goToNextChapter}
                className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40"
              >{t('storyView.next')}</button>
            </div>
          )}
        </section>
        <CommentSection storyId={storyId} />
      </div>

      {showBackToTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          title={t('storyView.backToTop')}
          aria-label={t('storyView.scrollBackToTopOfPage')}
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
