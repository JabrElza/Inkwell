import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/useAuth.js'
import { getConversations } from '../lib/messageRepository.js'
import { useTranslation } from 'react-i18next'

const POLL_INTERVAL_MS = 5000

export default function useConversations() {
  const { t } = useTranslation()
  const { guest, username } = useAuth()
  const [conversationState, setConversationState] = useState({ username: null, conversations: [] })
  const [errorState, setErrorState] = useState({ username: null, message: '' })
  // Only the newest request may update state, so a slow older response can't overwrite fresher counts.
  const requestIdRef = useRef(0)

  const conversations = !guest && conversationState.username === username
    ? conversationState.conversations
    : []
  const conversationError = !guest && errorState.username === username
    ? errorState.message
    : ''
  const unreadTotal = conversations.reduce((total, conversation) => total + conversation.unreadCount, 0)

  // Drop cached counts on logout so the same user signing back in never sees stale badges.
  if (guest && (conversationState.username !== null || errorState.username !== null)) {
    setConversationState({ username: null, conversations: [] })
    setErrorState({ username: null, message: '' })
  }

  const refreshConversations = useCallback(async () => {
    const requestId = ++requestIdRef.current
    try {
      const freshConversations = await getConversations()
      if (requestId !== requestIdRef.current) return
      setConversationState({ username, conversations: freshConversations })
      setErrorState({ username, message: '' })
    } catch (error) {
      if (requestId !== requestIdRef.current) return
      // Without a trustworthy unread count, show no badges rather than stale ones.
      setConversationState((current) => ({
        username,
        conversations: current.username === username
          ? current.conversations.map((conversation) => ({ ...conversation, unreadCount: 0 }))
          : [],
      }))
      setErrorState({
        username,
        message: error.message || t('messages.loadConversationsError'),
      })
    }
  }, [username, t])

  useEffect(() => {
    if (guest) return undefined

    let pending = false
    const poll = async () => {
      if (pending) return
      pending = true
      try {
        await refreshConversations()
      } finally {
        pending = false
      }
    }

    poll()
    const timer = setInterval(poll, POLL_INTERVAL_MS)
    return () => {
      clearInterval(timer)
      requestIdRef.current += 1
    }
  }, [guest, refreshConversations])

  return { conversations, conversationError, unreadTotal, refreshConversations }
}
