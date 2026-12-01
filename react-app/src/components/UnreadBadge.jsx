import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

const MAX_COUNT = 999
const EXIT_MS = 150

// `decorative` hides the badge from screen readers when a parent already announces the count.
export default function UnreadBadge({ count, decorative = false, className = '' }) {
  const { t } = useTranslation()
  const [display, setDisplay] = useState(count > 0 ? count : 0)
  const [leaving, setLeaving] = useState(false)
  const [bumps, setBumps] = useState(0)

  // Adjusting state during render keeps the exit animation without setting state inside an effect.
  if (count > 0 && (count !== display || leaving)) {
    if (display > 0 && !leaving) setBumps((current) => current + 1)
    setDisplay(count)
    setLeaving(false)
  } else if (!(count > 0) && display > 0 && !leaving) {
    setLeaving(true)
  }

  useEffect(() => {
    if (!leaving) return undefined
    const timer = setTimeout(() => {
      setDisplay(0)
      setLeaving(false)
      setBumps(0)
    }, EXIT_MS)
    return () => clearTimeout(timer)
  }, [leaving])

  if (display <= 0) return null

  const text = display > MAX_COUNT ? `${MAX_COUNT}+` : String(display)
  const accessibility = decorative || leaving
    ? { 'aria-hidden': 'true' }
    : { role: 'img', 'aria-label': t('navigation.unreadMessages', { count: text }) }
  const animation = leaving ? 'aha-badge-out' : bumps > 0 ? 'aha-badge-bump' : 'aha-badge-in'

  return (
    <span {...accessibility} className={`inline-flex shrink-0 ${className}`}>
      <span
        key={bumps}
        className={`${animation} inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[11px] font-semibold leading-none tabular-nums text-white [:root[data-theme=dark]_&]:text-primary-foreground`}
      >
        {text}
      </span>
    </span>
  )
}
