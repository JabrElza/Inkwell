
const RATING_ENDPOINT = 'backend'

export async function getStoryRating(storyId) {
  const response = await fetch(
    `${RATING_ENDPOINT}/GetStoryRating.php?storyId=${encodeURIComponent(storyId)}`,
    { credentials: 'include', cache: 'no-store' }
  )

  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to load rating')
  }

  return data
}

export async function submitStoryRating(storyId, rating) {
  const response = await fetch(`${RATING_ENDPOINT}/SubmitRating.php`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ storyId: Number(storyId), rating }),
  })

  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to submit rating')
  }

  return data
}
