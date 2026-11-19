import { useCallback, useEffect, useRef } from 'react'
import { useAuth } from '../context/useAuth.js'

const PREFIX = 'inkwell-feed-scroll:'

function storageKey(feedKey, username) {
  return `${PREFIX}${username || 'guest'}:${feedKey}`
}

function readSavedPosition(key) {
  try {
    const value = sessionStorage.getItem(key)
    if (!value) return null

    const saved = JSON.parse(value)
    if (!Number.isFinite(saved.scrollY) || saved.scrollY < 0) return null
    return saved
  } catch {
    return null
  }
}

function savePosition(key, storyId = null) {
  const card = storyId == null
    ? null
    : document.querySelector(`[data-feed-story-id="${CSS.escape(String(storyId))}"]`)
  const saved = {
    scrollY: window.scrollY,
    storyId,
    storyOffset: card ? card.getBoundingClientRect().top : null,
  }

  try {
    sessionStorage.setItem(key, JSON.stringify(saved))
  } catch {
    // Navigation should continue when session storage is unavailable.
  }
}

function restorePosition(saved) {
  if (!saved) return

  const card = saved.storyId == null
    ? null
    : document.querySelector(`[data-feed-story-id="${CSS.escape(String(saved.storyId))}"]`)
  const target = card && Number.isFinite(saved.storyOffset)
    ? card.getBoundingClientRect().top + window.scrollY - saved.storyOffset
    : saved.scrollY
  const maximum = Math.max(0, document.documentElement.scrollHeight - window.innerHeight)

  window.scrollTo({ top: Math.max(0, Math.min(target, maximum)), behavior: 'instant' })
}

export function useFeedScrollRestoration(feedKey, ready, visitKey) {
  const { username } = useAuth()
  const key = storageKey(feedKey, username)
  const restoredRef = useRef(false)
  const keyRef = useRef(key)
  const visitRef = useRef(visitKey)

  useEffect(() => {
    if (keyRef.current !== key || visitRef.current !== visitKey) {
      keyRef.current = key
      visitRef.current = visitKey
      restoredRef.current = false
    }
  }, [key, visitKey])

  const saveForStory = useCallback((storyId) => {
    savePosition(key, storyId)
  }, [key])

  useEffect(() => {
    if (!ready || restoredRef.current) return undefined

    let secondFrame
    const firstFrame = window.requestAnimationFrame(() => {
      secondFrame = window.requestAnimationFrame(() => {
        restorePosition(readSavedPosition(key))
        restoredRef.current = true
      })
    })

    return () => {
      window.cancelAnimationFrame(firstFrame)
      if (secondFrame != null) window.cancelAnimationFrame(secondFrame)
    }
  }, [key, ready])

  useEffect(() => {
    if (!ready) return undefined

    let frame = null
    const saveAfterScroll = () => {
      if (frame != null) window.cancelAnimationFrame(frame)
      frame = window.requestAnimationFrame(() => {
        frame = null
        savePosition(key)
      })
    }
    const saveNow = () => savePosition(key)
    window.addEventListener('scroll', saveAfterScroll, { passive: true })
    window.addEventListener('pagehide', saveNow)
    return () => {
      window.removeEventListener('scroll', saveAfterScroll)
      window.removeEventListener('pagehide', saveNow)
      if (frame != null) window.cancelAnimationFrame(frame)
    }
  }, [key, ready])

  return saveForStory
}
