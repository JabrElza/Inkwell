export async function getProfile(username) {
  const query = username ? `?${new URLSearchParams({ username })}` : ''

  try {
    const response = await fetch(`backend/Profile.php${query}`, { credentials: 'include', cache: 'no-store' })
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

// Resolves to true/false for whether the signed-in user follows `username`; unreadable replies count as not following.
export async function getFollowStatus(username) {
  try {
    const query = new URLSearchParams({ target_username: username })
    const response = await fetch(`backend/Follow.php?${query}`, { credentials: 'include', cache: 'no-store' })
    const data = await response.json()
    return response.ok && data.success === true && data.following === true
  } catch {
    return false
  }
}

// Resolves to { loggedOut: true } on 401/403, otherwise { following } as reported by the server. Throws on failure.
export async function setFollowing(username, follow) {
  const query = new URLSearchParams({ target_username: username, action: follow ? 'follow' : 'unfollow' })
  const response = await fetch(`backend/Follow.php?${query}`, {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
  })

  if (response.status === 401 || response.status === 403) {
    return { loggedOut: true }
  }

  const data = await response.json()
  if (!response.ok || data.success !== true || typeof data.following !== 'boolean') {
    throw new Error('Unable to update follow status')
  }

  return { loggedOut: false, following: data.following }
}

export async function updateProfile({ description, email, city }) {
  const body = new URLSearchParams({ description, email, city: city ?? '' })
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
// Returns the server-confirmed privacy state for the authenticated owner.
export async function setProfileHidden(hidden, { signal } = {}) {
  if (typeof hidden !== 'boolean') {
    throw new TypeError('Profile privacy must be a boolean')
  }

  const response = await fetch('backend/HideProfile.php', {
    method: 'POST',
    credentials: 'include',
    cache: 'no-store',
    body: new URLSearchParams({ hidden: String(hidden) }),
    signal,
  })
  const data = await response.json()

  if (!response.ok || data?.success !== true || typeof data.hidden !== 'boolean') {
    throw new Error('Unable to update profile privacy. Please try again.')
  }

  return data.hidden
}

export const profilePictureTypes = ['image/png', 'image/jpeg']
export const profilePictureMaxBytes = 2 * 1024 * 1024

// Sends the chosen image to the server; the server decides where it is stored.
export async function uploadProfilePicture(file) {
  if (file.size > profilePictureMaxBytes) {
    throw new Error('Profile picture must be 2 MB or smaller.')
  }
  const body = new FormData()
  body.append('picture', file)

  const response = await fetch('backend/UploadProfilePicture.php', {
    method: 'POST',
    credentials: 'include',
    body,
  })
  const data = await response.json().catch(() => ({}))

  if (!response.ok || data.success !== true) {
    throw new Error(data.error || 'Unable to upload profile picture')
  }

  return true
}
