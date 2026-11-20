export async function searchInStory(storyId, query) {
  const params = new URLSearchParams({ storyId: String(storyId), q: query })
  const response = await fetch(`backend/SearchInStory.php?${params}`, {
    credentials: 'include',
    cache: 'no-store',
  })
  const data = await response.json()

  if (!response.ok || data.success !== true || !Array.isArray(data.matches)) {
    throw new Error(data.error || 'Unable to search this story')
  }

  return data
}
