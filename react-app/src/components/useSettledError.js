import { useEffect, useState } from 'react'

// Empty-field ("warning") errors show immediately; other errors wait until typing pauses.
export default function useSettledError(error, delay = 100) {
  const [settled, setSettled] = useState(null)
  const message = error?.message
  const level = error?.level

  useEffect(() => {
    if (!message || level === 'warning') return undefined
    const timer = setTimeout(() => setSettled({ message, level }), delay)
    return () => clearTimeout(timer)
  }, [message, level, delay])

  if (!error || error.level === 'warning') return error
  return settled?.message === error.message ? error : null
}