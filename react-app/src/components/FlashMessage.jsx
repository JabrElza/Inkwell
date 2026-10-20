import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

const ENTER_MS = 250
const DISPLAY_MS = 2000
const EXIT_MS = 250

// Shows a brief message passed via navigate(path, { state: { flash: 'text' } }). Mounted once in Layout.
export default function FlashMessage({ messageOverride, typeOverride, onDismiss }) {
  const location = useLocation()
  const message = messageOverride ?? location.state?.flash
  const type = typeOverride ?? location.state?.flashType
  // Each navigation has its own key, so a repeated message on a new navigation shows again.
  const [progress, setProgress] = useState({ key: null, stage: 'visible' })
  const [paused, setPaused] = useState(false)
  const stage = progress.key === location.key ? progress.stage : 'visible'

  useEffect(() => {
    if (!message) return
    // Clear the saved state so a page refresh doesn't replay the message.
    window.history.replaceState({ ...window.history.state, usr: null }, '')
  }, [message, location.key])

  // The display timer starts after the entrance animation and holds while hovered or focused.
  useEffect(() => {
    if (!message || stage !== 'visible' || paused) return undefined
    const timer = setTimeout(() => setProgress({ key: location.key, stage: 'exiting' }), ENTER_MS + DISPLAY_MS)
    return () => clearTimeout(timer)
  }, [message, stage, paused, location.key])

  useEffect(() => {
    if (stage !== 'exiting') return undefined
    const timer = setTimeout(() => setProgress({ key: location.key, stage: 'gone' }), EXIT_MS)
    return () => clearTimeout(timer)
  }, [stage, location.key])

  useEffect(() => {
    if (messageOverride && stage === 'gone') onDismiss?.()
  }, [messageOverride, onDismiss, stage])

  if (!message || stage === 'gone') return null

  return (
    <div
      role="status"
      tabIndex={-1}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`${stage === 'exiting' ? 'aha-toast-out' : 'aha-toast'} fixed top-4 right-4 z-50 max-w-[calc(100vw-2rem)] rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${
        type === 'error'
          ? 'border-danger/20 bg-danger-bg text-danger'
          : type === 'success'
            ? 'border-success/20 bg-success-bg text-success'
            : 'border-transparent bg-primary text-primary-foreground'
      }`}
    >
      {message}
    </div>
  )
}