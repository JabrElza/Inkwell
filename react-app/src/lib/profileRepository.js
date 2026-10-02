export async function getProfile() {
  const response = await fetch('backend/Profile.php', { credentials: 'include' })
  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to load profile')
  }

  return data
}

export async function updateDescription(description) {
  const body = new URLSearchParams({ description })
  const response = await fetch('backend/ChangeProfile.php', {
    method: 'POST',
    credentials: 'include',
    body,
  })
  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to update description')
  }

  return true
}