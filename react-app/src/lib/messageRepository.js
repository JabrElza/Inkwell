async function readJson(response) {
  try {
    return await response.json()
  } catch {
    return {}
  }
}

export async function getConversations() {
  const response = await fetch('backend/GetConversations.php', { credentials: 'include' })
  const data = await readJson(response)

  if (!response.ok || data.success !== true || !Array.isArray(data.conversations)) {
    throw new Error(data.error || 'Unable to load conversations')
  }

  return data.conversations.map((conversation) => {
    const unreadCount = Number(conversation.unreadCount)
    return {
      ...conversation,
      unreadCount: Number.isSafeInteger(unreadCount) && unreadCount > 0 ? unreadCount : 0,
    }
  })
}

export async function getMessages(username) {
  const query = new URLSearchParams({ username })
  const response = await fetch(`backend/Messages.php?${query}`, { credentials: 'include' })
  const data = await readJson(response)

  if (response.status === 404) {
    const error = new Error('User could not be found.')
    error.notFound = true
    throw error
  }
  if (!response.ok || data.success !== true || !Array.isArray(data.messages)) {
    throw new Error(data.error || 'Unable to load messages')
  }

  return data.messages
}

export async function sendMessage(recipientUsername, messageText) {
  const response = await fetch('backend/SendMessage.php', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ recipientUsername, messageText }),
  })
  const data = await readJson(response)

  if (!response.ok || data.success !== true || !data.message) {
    throw new Error(data.error || 'Unable to send message')
  }

  return data.message
}

export async function searchUsers(text) {
  const query = new URLSearchParams({ query: text })
  const response = await fetch(`backend/SearchUsers.php?${query}`, { credentials: 'include' })
  const data = await readJson(response)

  if (!response.ok || data.success !== true || !Array.isArray(data.users)) {
    throw new Error(data.error || 'Unable to search users')
  }

  return data.users.map((user) => user.username)
}