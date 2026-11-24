export async function getLibrary(username, { signal } = {}) {
  const query = username ? `?${new URLSearchParams({ library: username })}` : ''
  const response = await fetch(`backend/UserLibrary.php${query}`, {
    credentials: 'include',
    cache: 'no-store',
    signal,
  })
  const data = await response.json()

  if (!response.ok || data?.success !== true || !['public', 'private'].includes(data.visibility)) {
    throw new Error('Unable to load the library.')
  }
  if (username && data.visibility === 'private') {
    return { visibility: 'private', completedBooks: [], achievements: [] }
  }
  if (!Array.isArray(data.completedBooks) || !Array.isArray(data.achievements)
    || !data.completedBooks.every((book) => book
      && typeof book.title === 'string'
      && typeof book.author === 'string'
      && (book.completedAt === undefined || typeof book.completedAt === 'string')
      && (book.canOpen === undefined || typeof book.canOpen === 'boolean'))
    || !data.achievements.every((achievement) => achievement && typeof achievement.name === 'string')) {
    throw new Error('Unable to load the library.')
  }
  return data
}

export async function setLibraryVisibility(visibility, { signal } = {}) {
  if (!['public', 'private'].includes(visibility)) {
    throw new TypeError('Invalid library visibility.')
  }
  const response = await fetch(`backend/UserLibrary.php?action=${visibility}`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    signal,
  })
  const data = await response.json()
  if (!response.ok || data?.success !== true || data.visibility !== visibility) {
    throw new Error('Unable to update library visibility.')
  }
  return data.visibility
}
