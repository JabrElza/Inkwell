export async function getReviewPriority() {
  const response = await fetch('backend/GetReviewPriority.php', {
    credentials: 'include',
    cache: 'no-store',
  })
  const data = await response.json()
  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to load review priority')
  }
  return data
}
