export async function getProfile() {
  const response = await fetch('backend/Profile.php', { credentials: 'include' })
  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to load profile')
  }

  return data
}

export async function updateProfile({ description, email }) {
  const body = new URLSearchParams({ description, email })
  const response = await fetch('backend/ChangeProfile.php', {
    method: 'POST',
    credentials: 'include',
    body,
  })
  const data = await response.json()

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to update profile')
  }

  return true
}