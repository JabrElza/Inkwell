export async function listFeedStories() {
  const response = await fetch('backend/GetStories.php', { credentials: 'include', cache: 'no-store' })
  const data = await response.json()

  if (!response.ok || data.success !== true || !Array.isArray(data.stories)) {
    throw new Error(data.error || 'Unable to load stories')
  }

  return data.stories
}

export async function listFollowingFeedStories() {
  const response = await fetch('backend/GetFollowingFeed.php', {
    credentials: 'include',
    cache: 'no-store',
  })
  const data = await response.json()

  if (!response.ok || data.success !== true || !Array.isArray(data.stories)) {
    throw new Error(data.error || 'Unable to load stories')
  }

  return data.stories
}

export async function searchStories(tagIds = []) {
  const query = new URLSearchParams()
  const selectedTags = Array.isArray(tagIds) ? tagIds : (tagIds ? [tagIds] : [])
  if (selectedTags.length === 1) query.set('has_all_tags', selectedTags[0])
  if (selectedTags.length > 1) query.set('has_any_tags', selectedTags.join(','))
  const response = await fetch(`backend/Search.php?${query}`, { credentials: 'include' })
  const data = await response.json()

  if (!response.ok || data.success !== true || !Array.isArray(data.stories)) {
    throw new Error(data.error || 'Unable to search stories')
  }

  return data.stories
}

async function fetchPublishedResource(endpoint, parameter, id, field) {
  const query = new URLSearchParams({ [parameter]: String(id) })
  const response = await fetch(`backend/${endpoint}.php?${query}`, {
    credentials: 'include',
  })
  const data = await response.json()

  if ((response.status === 400 || response.status === 404) && data.success === false) {
    return null
  }

  if (!response.ok || data.success !== true || !data[field]) {
    throw new Error(data.error || `Unable to load ${field}`)
  }

  return data[field]
}

export async function getStory(storyId) {
  return fetchPublishedResource('GetStory', 'storyId', storyId, 'story')
}

export async function getChapter(chapterId) {
  return fetchPublishedResource('GetChapter', 'chapterId', chapterId, 'chapter')
}

export async function getTableOfContents(storyId) {
  return fetchPublishedResource('TableOfContents', 'storyId', storyId, 'chapters')
}

export async function getEditorChapters(storyId) {
  const query = new URLSearchParams({
    storyId: String(storyId),
  })

  const response = await fetch(`backend/GetChapters.php?${query}`, {
    credentials: 'include',
    cache: 'no-store',
  })

  const data = await response.json()

  if (!response.ok || data.success !== true || !Array.isArray(data.chapters)) {
    throw new Error(data.error || 'Unable to load chapters')
  }

  return data.chapters
}
