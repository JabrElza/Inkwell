export const reportMaxLength = 1000

export async function submitReport(storyId, content) {
  const body = new FormData()
  body.append('story_id', String(storyId))
  body.append('content', content)

  const response = await fetch('backend/Report.php', {
    method: 'POST',
    credentials: 'include',
    body,
  })

  const data = await response.json().catch(() => ({}))

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to send report')
  }
}