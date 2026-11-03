
const CHANGE_EVENT = 'inkwell-bookmarks-changed'

async function request(endpoint, options = {}) {
  const response = await fetch(`backend/${endpoint}.php`, {
    credentials: 'include',
    cache: 'no-store',
    ...options,
  })

  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to update bookmarks')
  }

  return data
}

export async function getBookmarks() {
  const data = await request('GetBookmarks')
  return Array.isArray(data.stories) ? data.stories : []
}

export async function setBookmark(storyId, bookmarked) {
  await request(bookmarked ? 'AddBookmark' : 'RemoveBookmark', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ storyId }),
  })

  window.dispatchEvent(new Event(CHANGE_EVENT))
}

export const bookmarksChangedEvent = CHANGE_EVENT
