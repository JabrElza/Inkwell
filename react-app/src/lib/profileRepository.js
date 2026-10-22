export async function getProfile(username) {
  const query = username ? `?${new URLSearchParams({ username })}` : ''

  try {
    const response = await fetch(`backend/Profile.php${query}`, { credentials: 'include' })
    const data = await response.json()

    if (response.status === 404) {
      return null
    }

    if (!response.ok || data.success !== true) {
      throw new Error('Unable to retrieve profile')
    }

    return data
  } catch {
    throw new Error('Could not load profile. Please try again.')
  }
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