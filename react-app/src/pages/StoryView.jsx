import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getChapter, getStory } from '../lib/storyRepository.js'
import placeholderCover from '../assets/story-cover-placeholder.svg'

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

export default function StoryView() {
  const { storyId } = useParams()
  const [story, setStory] = useState(null)
  const [storyStatus, setStoryStatus] = useState('loading')
  const [selectedChapterId, setSelectedChapterId] = useState(null)
  const [chapter, setChapter] = useState(null)
  const [chapterStatus, setChapterStatus] = useState('ready')
  const [showContents, setShowContents] = useState(false)
  const [showReadingSettings, setShowReadingSettings] = useState(false)
  const [fontSize, setFontSize] = useState(17)
  const [lineSpacing, setLineSpacing] = useState(1.9)

  useEffect(() => {
    let active = true

    async function loadStory() {
      setStoryStatus('loading')
      setStory(null)
      setChapter(null)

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

    async function loadChapter() {
      if (selectedChapterId === null) {
        setChapter(null)
        setChapterStatus('ready')
        return
      }

      setChapterStatus('loading')
      try {
        const result = await getChapter(selectedChapterId)
        if (!active) return
        setChapter(result)
        setChapterStatus(result ? 'ready' : 'error')
      } catch {
        if (active) setChapterStatus('error')
      }
    }

    loadChapter()
    return () => { active = false }
  }, [selectedChapterId])

  const blocks = useMemo(() => readableBlocks(chapter?.chapterBody), [chapter?.chapterBody])
  const chapters = story?.chapters ?? []
  const chapterIndex = chapters.findIndex((item) => item.chapterId === selectedChapterId)
  const hasPreviousChapter = chapterIndex > 0
  const hasNextChapter = chapterIndex >= 0 && chapterIndex < chapters.length - 1

  function goToPreviousChapter() {
    if (hasPreviousChapter) setSelectedChapterId(chapters[chapterIndex - 1].chapterId)
  }

  function goToNextChapter() {
    if (hasNextChapter) setSelectedChapterId(chapters[chapterIndex + 1].chapterId)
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
      <section className="border-b border-border bg-surface-purple">
        <div className="mx-auto max-w-3xl px-4 py-5">
          <Link to="/home" className="text-sm font-medium text-muted-foreground hover:text-foreground">
            ← Feed
          </Link>
          <div className="mt-4 flex gap-5">
            <img
              src={story.coverUrl || placeholderCover}
              alt={`Cover of ${story.storyTitle}`}
              className="h-28 w-20 flex-none rounded-md object-cover"
            />
            <div className="min-w-0">
              <h1 className="text-xl leading-tight">{story.storyTitle}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {story.author || 'Unknown author'} · <span className="rounded bg-surface-yellow px-2 py-0.5 text-xs text-foreground">{story.genre || 'Uncategorized'}</span>
              </p>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{story.description || 'No description available.'}</p>
              <p className="mt-2 text-sm" aria-label={story.rating == null ? 'Not yet rated' : `Rated ${story.rating} out of 5 stars`}>
                <span aria-hidden="true">{story.rating == null ? '☆' : '★'}</span>{' '}
                {story.rating == null ? 'Not yet rated' : `${story.rating.toFixed(1)} / 5`}
                <span className="ml-3 text-xs text-muted-foreground">{chapters.length} {chapters.length === 1 ? 'chapter' : 'chapters'}</span>
              </p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-3xl px-4 py-5">
        {chapters.length === 0 ? (
        <section className="rounded-xl border border-border bg-card py-12 text-center">
          <h2 className="text-xl">No chapters available yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Check back when this author publishes a chapter.</p>
        </section>
      ) : (
        <section aria-label="Story chapter">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              aria-expanded={showContents}
              onClick={() => setShowContents((current) => !current)}
              className="rounded-md border border-border bg-card px-3 py-2 text-xs font-medium"
            >
              Contents
            </button>
            <span className="text-xs text-muted-foreground">
              Ch. {chapters[chapterIndex]?.chapterNum}: {chapters[chapterIndex]?.chapterTitle}
            </span>
            <button
              type="button"
              aria-expanded={showReadingSettings}
              onClick={() => setShowReadingSettings((current) => !current)}
              className="rounded-md border border-border bg-card px-3 py-2 text-xs font-medium"
            >
              Reading
            </button>
          </div>

          {showContents && (
            <nav className="mt-4 overflow-hidden rounded-lg border border-border bg-card" aria-label="Table of contents">
              {chapters.map((item) => (
                <button
                  key={item.chapterId}
                  type="button"
                  aria-current={selectedChapterId === item.chapterId ? 'true' : undefined}
                  onClick={() => {
                    setSelectedChapterId(item.chapterId)
                    setShowContents(false)
                  }}
                  className="block w-full border-b border-border px-4 py-3 text-left text-sm last:border-b-0 hover:bg-muted"
                >
                  {item.chapterNum}. {item.chapterTitle || `Chapter ${item.chapterNum}`}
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

          <div className={`relative mt-4 rounded-xl border border-border bg-card p-5 sm:p-6 ${chapters.length > 1 ? 'px-16 sm:px-20' : ''}`}>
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
            <article className="reader-prose mt-5" style={{ fontSize, lineHeight: lineSpacing }} aria-label={chapter.chapterTitle || `Chapter ${chapter.chapterNum} text`}>
              {blocks.map((block, index) => {
                if (block.tag === 'h1' || block.tag === 'h2') {
                  return <h3 key={index}>{block.text}</h3>
                }
                if (block.tag === 'blockquote') {
                  return <blockquote key={index}>{block.text}</blockquote>
                }
                return <p key={index}>{block.text}</p>
              })}
            </article>
          )}
          </div>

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
      )}
      </div>
    </div>
  )
}
