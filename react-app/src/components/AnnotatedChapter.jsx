import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { getAnnotations, postAnnotation, deleteAnnotation } from '../lib/annotationRepository.js'

const MAX_ANNOTATION_LENGTH = 2000

const ANNOTATED_STYLE = {
  backgroundColor: 'rgba(250, 204, 21, 0.35)',
  borderBottom: '2px solid rgba(202, 138, 4, 0.9)',
  cursor: 'pointer',
}
const PENDING_STYLE = { backgroundColor: 'rgba(99, 102, 241, 0.3)' }
const SEARCH_STYLE = { backgroundColor: 'rgba(45, 212, 191, 0.38)' }
const ACTIVE_SEARCH_STYLE = { backgroundColor: 'rgba(251, 146, 60, 0.6)', outline: '2px solid rgba(194, 65, 12, 0.9)' }

function previewText(text) {
  return text.length > 80 ? `${text.slice(0, 77)}…` : text
}

function trimRange(text, start, end) {
  let from = start
  let to = end
  while (from < to && /\s/.test(text[from])) from += 1
  while (to > from && /\s/.test(text[to - 1])) to -= 1
  return { from, to }
}

function positionInChapter(container, offset, blockStarts) {
  const element = container.nodeType === Node.ELEMENT_NODE ? container : container.parentElement
  const blockElement = element?.closest('[data-block-index]')
  if (!blockElement) return null

  const index = Number(blockElement.dataset.blockIndex)
  const range = document.createRange()
  range.selectNodeContents(blockElement)
  range.setEnd(container, offset)
  return blockStarts[index] + range.toString().length
}

function blockIndexAt(position, blockStarts) {
  let found = 0
  blockStarts.forEach((start, index) => {
    if (start <= position) found = index
  })
  return found
}

function normalizeAnnotation(raw, textLength) {
  const start = Number(raw?.startPosition)
  const end = Number(raw?.endPosition)
  if (!Number.isInteger(start) || !Number.isInteger(end)) return null

  const from = Math.max(0, start)
  const to = Math.min(textLength, end)
  if (to <= from) return null

  return {
    annotationId: raw.annotationId ?? `${from}-${to}-${raw.comment}`,
    startPosition: from,
    endPosition: to,
    comment: String(raw.comment ?? ''),
    username: raw.username ? String(raw.username) : '',
    canDelete: raw.canDelete === true,
  }
}

export default function AnnotatedChapter({
  chapterId,
  blocks,
  chapterText,
  fontSize,
  lineSpacing,
  label,
  showAnnotations = true,
  onAnnotationCreated,
  searchMatches = [],
  activeSearchMatchIndex = -1,
}) {
  const articleRef = useRef(null)

  const [annotations, setAnnotations] = useState([])
  const [listStatus, setListStatus] = useState('loading')
  const [pending, setPending] = useState(null)
  const [composing, setComposing] = useState(null)
  const [text, setText] = useState('')
  const [postStatus, setPostStatus] = useState('idle')
  const [formError, setFormError] = useState('')
  const [active, setActive] = useState(null)
  const [deletingId, setDeletingId] = useState(null)
  const [deleteError, setDeleteError] = useState('')

  const { blockStarts, fullText } = useMemo(() => {
    const starts = []
    let position = 0
    blocks.forEach((block) => {
      starts.push(block.startPosition ?? position)
      position += block.text.length + 1
    })
    return { blockStarts: starts, fullText: chapterText ?? blocks.map((block) => block.text).join('\n') }
  }, [blocks, chapterText])

  useEffect(() => {
    let alive = true

    async function loadAnnotations() {
      setListStatus('loading')
      try {
        const result = await getAnnotations(chapterId)
        if (!alive) return
        setAnnotations(result.map((item) => normalizeAnnotation(item, fullText.length)).filter(Boolean))
        setListStatus('ready')
      } catch {
        if (alive) {
          setAnnotations([])
          setListStatus('error')
        }
      }
    }

    loadAnnotations()
    return () => { alive = false }
  }, [chapterId, fullText])

  useEffect(() => {
    function updateSelection() {
      if (composing) return

      const selected = window.getSelection()
      if (!selected || selected.rangeCount === 0 || selected.isCollapsed) {
        setPending(null)
        return
      }

      const range = selected.getRangeAt(0)
      if (!articleRef.current || !articleRef.current.contains(range.commonAncestorContainer)) {
        setPending(null)
        return
      }

      const startPoint = positionInChapter(range.startContainer, range.startOffset, blockStarts)
      const endPoint = positionInChapter(range.endContainer, range.endOffset, blockStarts)
      if (startPoint === null || endPoint === null) {
        setPending(null)
        return
      }

      const { from, to } = trimRange(fullText, startPoint, endPoint)
      if (to <= from) {
        setPending(null)
        return
      }

      setPending({ start: from, end: to })
    }

    document.addEventListener('mouseup', updateSelection)
    document.addEventListener('keyup', updateSelection)
    return () => {
      document.removeEventListener('mouseup', updateSelection)
      document.removeEventListener('keyup', updateSelection)
    }
  }, [blockStarts, fullText, composing])

  function startComposing() {
    if (!pending) return
    setComposing({ start: pending.start, end: pending.end })
    setPending(null)
    setText('')
    setFormError('')
    setActive(null)
    window.getSelection()?.removeAllRanges()
  }

  function cancelComposing() {
    setComposing(null)
    setText('')
    setFormError('')
  }

  async function handlePost() {
    if (!composing || postStatus === 'posting') return

    const comment = text.trim()
    if (comment === '') {
      setFormError('Annotation cannot be empty. Please write something before posting.')
      return
    }
    if (comment.length > MAX_ANNOTATION_LENGTH) {
      setFormError(`Annotation must be ${MAX_ANNOTATION_LENGTH} characters or fewer.`)
      return
    }

    setPostStatus('posting')
    setFormError('')
    try {
      const created = await postAnnotation(chapterId, composing.start, composing.end, comment)
      const saved = normalizeAnnotation(
        { startPosition: composing.start, endPosition: composing.end, comment, ...created },
        fullText.length
      )
      if (saved) {
        setAnnotations((current) => [...current, saved])
        setActive({ blockIndex: blockIndexAt(saved.endPosition - 1, blockStarts), ids: [saved.annotationId] })
        onAnnotationCreated?.()
      }
      setComposing(null)
      setText('')
    } catch (error) {
      setFormError(error.message || 'Unable to post annotation')
    } finally {
      setPostStatus('idle')
    }
  }

  async function handleDelete(annotationId) {
    if (!window.confirm('Delete this annotation permanently?')) return
    setDeletingId(annotationId)
    setDeleteError('')
    try {
      await deleteAnnotation(annotationId)
      setAnnotations((current) => current.filter((item) => item.annotationId !== annotationId))
      setActive((current) => {
        if (!current) return null
        const remaining = current.ids.filter((id) => id !== annotationId)
        return remaining.length ? { ...current, ids: remaining } : null
      })
    } catch (error) {
      setDeleteError(error.message || 'Unable to delete annotation')
    } finally {
      setDeletingId(null)
    }
  }

  function openAnnotations(covering, blockIndex) {
    if (!window.getSelection()?.isCollapsed) return

    const ids = covering.map((item) => item.annotationId)
    setActive((current) =>
      current && current.blockIndex === blockIndex && current.ids.join() === ids.join()
        ? null
        : { blockIndex, ids }
    )
  }

  function renderContent(block, index) {
    const blockStart = blockStarts[index]
    const blockEnd = blockStart + block.text.length
    const marks = showAnnotations
      ? annotations.filter((item) => item.endPosition > blockStart && item.startPosition < blockEnd)
      : []
    const pendingRange = composing && composing.end > blockStart && composing.start < blockEnd ? composing : null
    const searchRanges = searchMatches.filter((item) => item.endPosition > blockStart && item.startPosition < blockEnd)
    if (marks.length === 0 && !pendingRange && searchRanges.length === 0) return block.text

    const cuts = new Set([blockStart, blockEnd])
    marks.forEach((item) => {
      cuts.add(Math.max(item.startPosition, blockStart))
      cuts.add(Math.min(item.endPosition, blockEnd))
    })
    if (pendingRange) {
      cuts.add(Math.max(pendingRange.start, blockStart))
      cuts.add(Math.min(pendingRange.end, blockEnd))
    }
    searchRanges.forEach((item) => {
      cuts.add(Math.max(item.startPosition, blockStart))
      cuts.add(Math.min(item.endPosition, blockEnd))
    })
    const points = Array.from(cuts).sort((a, b) => a - b)

    return points.slice(0, -1).map((from, position) => {
      const to = points[position + 1]
      const piece = block.text.slice(from - blockStart, to - blockStart)
      const covering = marks.filter((item) => item.startPosition <= from && item.endPosition >= to)
      const isPending = pendingRange && pendingRange.start <= from && pendingRange.end >= to
      const searchMatch = searchRanges.find((item) => item.startPosition <= from && item.endPosition >= to)
      const isActiveSearch = searchMatch?.index === activeSearchMatchIndex
      const searchStyle = isActiveSearch ? ACTIVE_SEARCH_STYLE : SEARCH_STYLE

      if (covering.length > 0) {
        return (
          <mark
            key={from}
            role="button"
            tabIndex={0}
            title="View annotation"
            style={searchMatch ? { ...ANNOTATED_STYLE, ...searchStyle } : ANNOTATED_STYLE}
            data-search-active={isActiveSearch ? 'true' : undefined}
            onClick={() => openAnnotations(covering, index)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                openAnnotations(covering, index)
              }
            }}
          >
            {piece}
          </mark>
        )
      }
      if (isPending) return <mark key={from} style={PENDING_STYLE}>{piece}</mark>
      if (searchMatch) return <mark key={from} style={searchStyle} tabIndex={isActiveSearch ? -1 : undefined} data-search-active={isActiveSearch ? 'true' : undefined}>{piece}</mark>
      return piece
    })
  }

  const activeAnnotations = showAnnotations && active
    ? annotations.filter((item) => active.ids.includes(item.annotationId))
    : []
  const composeBlock = composing ? blockIndexAt(composing.end - 1, blockStarts) : -1
  const pendingBlock = pending && !composing ? blockIndexAt(pending.end - 1, blockStarts) : -1

  return (
    <div>
      <article ref={articleRef} className="reader-prose mt-5" style={{ fontSize, lineHeight: lineSpacing }} aria-label={label}>
        {blocks.map((block, index) => {
          const content = renderContent(block, index)
          let element = <p data-block-index={index}>{content}</p>
          if (block.tag === 'h1' || block.tag === 'h2') element = <h3 data-block-index={index}>{content}</h3>
          if (block.tag === 'blockquote') element = <blockquote className="border-l-4 border-border pl-4 italic" data-block-index={index}>{content}</blockquote>

          return (
            <Fragment key={index}>
              {element}
              {pendingBlock === index && (
                <div className="my-2 font-sans">
                  <button
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={startComposing}
                    className="rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground shadow-lg"
                  >
                    Add annotation
                  </button>
                </div>
              )}
              {active && active.blockIndex === index && activeAnnotations.length > 0 && (
                <div className="my-3 space-y-3 rounded-xl border border-border bg-card p-4 font-sans" role="region" aria-label="Annotations">
                  {deleteError && <p className="text-sm text-red-600" role="alert">{deleteError}</p>}
                  {activeAnnotations.map((item) => (
                    <div key={item.annotationId} className="space-y-1">
                      <div className="text-xs text-muted-foreground">On “{previewText(fullText.slice(item.startPosition, item.endPosition))}”</div>
                      {item.username && <div className="break-words text-sm font-semibold">{item.username}</div>}
                      <div className="break-words text-sm">{item.comment}</div>
                      {item.canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(item.annotationId)}
                          disabled={deletingId !== null}
                          className="rounded-lg border border-border px-3 py-1 text-xs text-red-600 disabled:opacity-50"
                          aria-label={`Delete annotation by ${item.username}`}
                        >
                          {deletingId === item.annotationId ? 'Deleting…' : 'Delete'}
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => setActive(null)}
                    className="rounded-xl border border-border px-3 py-1 text-xs font-medium hover:bg-muted"
                  >
                    Close
                  </button>
                </div>
              )}
              {composing && composeBlock === index && (
                <div className="my-3 space-y-2 rounded-xl border border-border bg-card p-4 font-sans" role="group" aria-label="Add annotation">
                  <div className="text-xs text-muted-foreground">
                    Annotating “{previewText(fullText.slice(composing.start, composing.end))}”
                  </div>
                  <label htmlFor="annotation-input" className="sr-only">Write an annotation</label>
                  <textarea
                    id="annotation-input"
                    autoFocus
                    value={text}
                    onChange={(event) => { setText(event.target.value); setFormError('') }}
                    rows={3}
                    placeholder="Write an annotation…"
                    className="w-full rounded-xl border border-border bg-background p-3 text-sm outline-none"
                  />
                  <div
                    className={`text-right text-xs ${text.length > MAX_ANNOTATION_LENGTH ? 'text-red-600' : 'text-muted-foreground'}`}
                    aria-live="polite"
                  >
                    {text.length} / {MAX_ANNOTATION_LENGTH}
                  </div>
                  {formError && <div className="text-sm text-red-600" role="alert">{formError}</div>}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handlePost}
                      disabled={postStatus === 'posting'}
                      className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {postStatus === 'posting' ? 'Posting…' : 'Post'}
                    </button>
                    <button
                      type="button"
                      onClick={cancelComposing}
                      disabled={postStatus === 'posting'}
                      className="rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </Fragment>
          )
        })}
      </article>

      {listStatus === 'error' && (
        <p className="mt-3 text-xs text-muted-foreground" role="status">Annotations could not be loaded.</p>
      )}
    </div>
  )
}
