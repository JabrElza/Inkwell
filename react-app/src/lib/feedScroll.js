const PREFIX = 'inkwell-feed-scroll:'

export function saveFeedScroll(feed) {
  try {
    sessionStorage.setItem(`${PREFIX}${feed}`, String(window.scrollY))
  } catch {
    // A disabled storage API should not prevent navigation.
  }
}

export function restoreFeedScroll(feed) {
  try {
    const saved = Number(sessionStorage.getItem(`${PREFIX}${feed}`))
    if (Number.isFinite(saved) && saved > 0) {
      window.scrollTo({ top: saved, behavior: 'instant' })
    }
  } catch {
    // A disabled storage API leaves the feed at its default position.
  }
}
