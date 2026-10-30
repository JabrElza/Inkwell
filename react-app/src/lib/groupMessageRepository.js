// Set this to the same directory used by messageRepository.js before deploying.
// Example: VITE_MESSAGE_API_BASE=/CSE442/2026-Fall/cse-442e/backend/
const configuredBase = import.meta.env.DEV
  ? '/backend/'
  : '/CSE442/2026-Fall/cse-442e/backend/'

function endpoint(filename, query) {
  const base = configuredBase
    ? new URL(configuredBase.replace(/\/?$/, '/'), window.location.origin)
    : new URL('backend/', document.baseURI)
  const url = new URL(filename, base)
  if (query) url.search = new URLSearchParams(query).toString()
  return url
}

async function request(filename, { body, query, signal } = {}) {
  const response = await fetch(endpoint(filename, query), {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'include',
    headers: body === undefined ? { Accept: 'application/json' } : {
      Accept: 'application/json', 'Content-Type': 'application/json',
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal,
  })
  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('Invalid response from group messaging service')
  }
  if (!response.ok || data?.success !== true) {
    throw new Error(typeof data?.error === 'string' ? data.error : 'Unable to load group messaging')
  }
  return data
}

function validMessage(message) {
  return message && ['number', 'string'].includes(typeof message.messageId)
    && typeof message.senderUsername === 'string' && typeof message.messageText === 'string'
}

function validConversation(conversation) {
  return conversation && ['number', 'string'].includes(typeof conversation.conversationId)
    && Array.isArray(conversation.participantUsernames)
    && conversation.participantUsernames.length >= 3
    && conversation.participantUsernames.every((name) => typeof name === 'string' && name !== '')
    && typeof conversation.lastMessageText === 'string'
}

export async function getGroupConversations(options = {}) {
  const data = await request('GetGroupConversations.php', options)
  if (!Array.isArray(data.conversations) || !data.conversations.every(validConversation)) {
    throw new Error('Invalid group conversation list response')
  }
  return data.conversations
}

export async function createGroupConversation(recipientUsernames, messageText) {
  const data = await request('CreateGroupConversation.php', {
    body: { recipientUsernames, messageText },
  })
  if (!validConversation(data.conversation) || !validMessage(data.message)) {
    throw new Error('Invalid group conversation response. Refresh Messages before retrying.')
  }
  return data
}

export async function getGroupMessages(conversationId, options = {}) {
  const data = await request('GetGroupMessages.php', {
    ...options, query: { conversationId },
  })
  if (!Array.isArray(data.messages) || !data.messages.every(validMessage)) {
    throw new Error('Invalid group message response')
  }
  return data.messages
}

export async function sendGroupMessage(conversationId, messageText) {
  const data = await request('SendGroupMessage.php', { body: { conversationId, messageText } })
  if (!validMessage(data.message)) throw new Error('Invalid group message response. Refresh Messages before retrying.')
  return data.message
}
