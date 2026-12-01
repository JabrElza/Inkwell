import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

// Right-click (or long-press on mobile) on selected text inside the container opens a small
// menu with "Define". The selected text is trimmed and lowercased before it is sent to the backend.
const LONG_PRESS_MS = 600
const LONG_PRESS_MOVE_LIMIT = 10
const IDLE_RESULT = { status: 'idle', definitions: [] }

export default function DefineMenu({ containerId }) {
  const { t } = useTranslation()
  const [menu, setMenu] = useState(null)
  const [result, setResult] = useState(IDLE_RESULT)
  const requestRef = useRef(0)
  const menuRef = useRef(null)

  function closeMenu() {
    requestRef.current += 1
    setMenu(null)
    setResult(IDLE_RESULT)
  }

  useEffect(() => {
    let pressTimer = null
    let pressStart = null

    function selectedTextInside() {
      const container = document.getElementById(containerId)
      const selection = window.getSelection()
      if (!container || !selection || selection.isCollapsed || !container.contains(selection.anchorNode)) return ''
      return selection.toString().trim()
    }

    function openMenu(x, y) {
      const text = selectedTextInside()
      if (!text) return false
      requestRef.current += 1
      setResult(IDLE_RESULT)
      setMenu({ x, y, text })
      return true
    }

    function handleContextMenu(event) {
      const container = document.getElementById(containerId)
      if (!container || !container.contains(event.target)) return
      if (openMenu(event.clientX, event.clientY)) event.preventDefault()
    }

    function cancelPress() {
      window.clearTimeout(pressTimer)
      pressTimer = null
      pressStart = null
    }

    function handleTouchStart(event) {
      if (menuRef.current?.contains(event.target)) return
      const container = document.getElementById(containerId)
      cancelPress()
      if (!container || !container.contains(event.target) || event.touches.length !== 1) {
        closeIfOutside(event)
        return
      }
      closeIfOutside(event)
      const touch = event.touches[0]
      pressStart = { x: touch.clientX, y: touch.clientY }
      pressTimer = window.setTimeout(() => {
        openMenu(pressStart.x, pressStart.y)
        pressTimer = null
      }, LONG_PRESS_MS)
    }

    function handleTouchMove(event) {
      if (!pressStart) return
      const touch = event.touches[0]
      if (Math.abs(touch.clientX - pressStart.x) > LONG_PRESS_MOVE_LIMIT
        || Math.abs(touch.clientY - pressStart.y) > LONG_PRESS_MOVE_LIMIT) {
        cancelPress()
      }
    }

    function closeIfOutside(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) closeMenu()
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') closeMenu()
    }

    document.addEventListener('contextmenu', handleContextMenu)
    document.addEventListener('mousedown', closeIfOutside)
    document.addEventListener('touchstart', handleTouchStart, { passive: true })
    document.addEventListener('touchmove', handleTouchMove, { passive: true })
    document.addEventListener('touchend', cancelPress)
    document.addEventListener('touchcancel', cancelPress)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', closeMenu, true)
    window.addEventListener('resize', closeMenu)
    return () => {
      cancelPress()
      document.removeEventListener('contextmenu', handleContextMenu)
      document.removeEventListener('mousedown', closeIfOutside)
      document.removeEventListener('touchstart', handleTouchStart)
      document.removeEventListener('touchmove', handleTouchMove)
      document.removeEventListener('touchend', cancelPress)
      document.removeEventListener('touchcancel', cancelPress)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', closeMenu, true)
      window.removeEventListener('resize', closeMenu)
    }
  }, [containerId])

  async function defineWord() {
    if (!menu) return
    const request = ++requestRef.current
    const word = menu.text.trim().toLowerCase()
    setResult({ status: 'loading', definitions: [] })
    try {
      const response = await fetch(`backend/DictionaryDefinition.php?q=${encodeURIComponent(word)}`, {
        credentials: 'include',
        cache: 'no-store',
      })
      const data = await response.json().catch(() => null)
      if (request !== requestRef.current) return
      if (data?.success && Array.isArray(data.definitions) && data.definitions.length > 0) {
        setResult({ status: 'ready', definitions: data.definitions })
      } else {
        setResult({ status: 'not-found', definitions: [] })
      }
    } catch {
      if (request === requestRef.current) setResult({ status: 'error', definitions: [] })
    }
  }

  if (!menu) return null

  const left = Math.max(8, Math.min(menu.x, window.innerWidth - 272))
  const top = Math.max(8, Math.min(menu.y, window.innerHeight - 280))

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={t('defineMenu.selectedTextMenu')}
      onMouseDown={(event) => event.preventDefault()}
      style={{ left, top }}
      className="fixed z-50 w-64 rounded-md border border-border bg-card text-sm shadow-lg"
    >
      <button
        type="button"
        role="menuitem"
        onClick={defineWord}
        className="block w-full rounded-md px-3 py-2 text-left font-medium hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >{t('defineMenu.define')}</button>
      {result.status !== 'idle' && (
        <div role="status" className="max-h-56 overflow-y-auto border-t border-border px-3 py-2">
          {result.status === 'loading' && <p className="text-muted-foreground">{t('defineMenu.lookingUp')}</p>}
          {result.status === 'not-found' && <p>{t('defineMenu.wordNotFound')}</p>}
          {result.status === 'error' && <p>{t('defineMenu.couldNotLookUpThisWord')}</p>}
          {result.status === 'ready' && (
            <ul className="list-disc space-y-1 pl-4">
              {result.definitions.map((definition, index) => <li key={index}>{definition}</li>)}
            </ul>
          )}
        </div>
      )}
    </div>
  )
}