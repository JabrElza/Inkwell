import { useEffect, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import UnreadBadge from '../components/UnreadBadge.jsx'
import { useAuth } from '../context/useAuth.js'
import { getMessages, searchUsers, sendMessage } from '../lib/messageRepository.js'

function formatTime(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  if (date.toDateString() === new Date().toDateString()) return time
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`
}

export default function Messages() {
  const auth = useAuth()
  const me = auth?.username ?? null
  const { conversations, conversationError: listError, refreshConversations } = useOutletContext()

  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [threadError, setThreadError] = useState('')
  const [threadLoading, setThreadLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)

  const [modalOpen, setModalOpen] = useState(false)
  const [recipient, setRecipient] = useState('')
  const [recipientError, setRecipientError] = useState('')
  const [starting, setStarting] = useState(false)
  const [suggestions, setSuggestions] = useState([])

  const recipientInputRef = useRef(null)
  const threadEndRef = useRef(null)
  const selectedRef = useRef(null)
  const selectionIdRef = useRef(0)
  const messageRequestIdRef = useRef(0)
  const pollInFlightRef = useRef(false)
  const sendingRef = useRef(false)
  const threadLoadingRef = useRef(false)
  const skipSearchRef = useRef(false)

  useEffect(() => {
    if (modalOpen) recipientInputRef.current?.focus()
  }, [modalOpen])

  useEffect(() => {
    if (!modalOpen) return undefined
    const onKeyDown = (event) => {
      if (event.key === 'Escape') closeModal()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalOpen])

  useEffect(() => {
    threadEndRef.current?.scrollIntoView?.({ block: 'end' })
  }, [messages, selected])

  useEffect(() => {
    const text = recipient.trim().replace(/^@/, '')
    if (!modalOpen || text === '' || skipSearchRef.current) {
      skipSearchRef.current = false
      setSuggestions([])
      return undefined
    }
    let cancelled = false
    const timer = setTimeout(async () => {
      try {
        const names = await searchUsers(text)
        if (!cancelled) setSuggestions(names)
      } catch {
        if (!cancelled) setSuggestions([])
      }
    }, 250)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [recipient, modalOpen])

  useEffect(() => {
    const timer = setInterval(async () => {
      if (document.hidden || sendingRef.current || threadLoadingRef.current || pollInFlightRef.current) return
      const current = selectedRef.current
      if (!current) return
      const selectionId = selectionIdRef.current
      const requestId = ++messageRequestIdRef.current
      pollInFlightRef.current = true
      try {
        const fresh = await getMessages(current)
        if (
          selectedRef.current !== current
          || selectionIdRef.current !== selectionId
          || messageRequestIdRef.current !== requestId
        ) return
        setMessages((old) =>
          old.length === fresh.length && old[old.length - 1]?.messageId === fresh[fresh.length - 1]?.messageId
            ? old
            : fresh
        )
      } catch {
        // Keep showing the current messages; the next check will try again.
      } finally {
        pollInFlightRef.current = false
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [])

  async function openConversation(username) {
    const selectionId = ++selectionIdRef.current
    selectedRef.current = username
    const requestId = ++messageRequestIdRef.current
    setSelected(username)
    setMessages([])
    setThreadError('')
    setSendError('')
    setDraft('')
    threadLoadingRef.current = true
    setThreadLoading(true)
    try {
      const fresh = await getMessages(username)
      if (
        selectedRef.current === username
        && selectionIdRef.current === selectionId
        && messageRequestIdRef.current === requestId
      ) {
        setMessages(fresh)
      }
    } catch (error) {
      if (selectionIdRef.current === selectionId && messageRequestIdRef.current === requestId) {
        setThreadError(error.message)
      }
    } finally {
      if (selectionIdRef.current === selectionId) {
        threadLoadingRef.current = false
        setThreadLoading(false)
      }
      await refreshConversations()
    }
  }

  function openModal() {
    setRecipient('')
    setRecipientError('')
    setSuggestions([])
    setModalOpen(true)
  }

  function closeModal() {
    setModalOpen(false)
    setRecipientError('')
    setSuggestions([])
  }

  function pickSuggestion(username) {
    if (username !== recipient) skipSearchRef.current = true
    setRecipient(username)
    setSuggestions([])
    setRecipientError('')
    recipientInputRef.current?.focus()
  }

  async function handleStartConversation(event) {
    event.preventDefault()
    const username = recipient.trim().replace(/^@/, '')
    if (username === '') {
      setRecipientError('A recipient is required.')
      return
    }
    if (me && username.toLowerCase() === me.toLowerCase()) {
      setRecipientError('You cannot start a conversation with yourself.')
      return
    }

    const selectionIdAtStart = selectionIdRef.current
    setStarting(true)
    try {
      const existing = await getMessages(username)
      if (selectionIdRef.current !== selectionIdAtStart) return
      ++selectionIdRef.current
      selectedRef.current = username
      ++messageRequestIdRef.current
      setModalOpen(false)
      setRecipientError('')
      setSelected(username)
      threadLoadingRef.current = false
      setThreadLoading(false)
      setMessages(existing)
      setThreadError('')
      setSendError('')
      setDraft('')
    } catch (error) {
      setRecipientError(error.notFound ? 'User could not be found.' : error.message)
    } finally {
      setStarting(false)
    }
  }

  async function handleSend(event) {
    event.preventDefault()
    const recipientUsername = selectedRef.current
    if (!recipientUsername || sendingRef.current) return

    const text = draft.trim()
    if (text === '') {
      setSendError('Message cannot be empty.')
      return
    }

    const selectionId = selectionIdRef.current
    sendingRef.current = true
    setSending(true)
    setSendError('')
    try {
      await sendMessage(recipientUsername, text)
      if (selectionIdRef.current === selectionId) {
        setDraft((current) => current.trim() === text ? '' : current)
        const requestId = ++messageRequestIdRef.current
        try {
          const fresh = await getMessages(recipientUsername)
          if (
            selectedRef.current === recipientUsername
            && selectionIdRef.current === selectionId
            && messageRequestIdRef.current === requestId
          ) {
            setMessages(fresh)
          }
        } catch {
          // The message was sent; it will show the next time the conversation loads.
        }
      }
      refreshConversations()
    } catch (error) {
      if (selectionIdRef.current === selectionId) {
        setSendError(error.message || 'Unable to send message')
      }
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const listedNames = conversations.map((conversation) => conversation.username)
  const showPendingEntry = selected && !listedNames.includes(selected)

  return (
    <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
      <aside className="flex w-full flex-col border-b border-border md:w-80 md:border-b-0 md:border-r" aria-label="Conversations">
        <div className="flex items-center justify-between px-5 py-4">
          <h1 className="flex-1 text-center text-2xl">Messages</h1>
          <button
            type="button"
            onClick={openModal}
            aria-label="New message"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary text-xl font-semibold leading-none text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            +
          </button>
        </div>

        {listError && (
          <p role="alert" className="mx-5 mb-3 text-sm text-danger">{listError}</p>
        )}

        <ul className="flex-1 overflow-y-auto">
          {showPendingEntry && (
            <li>
              <button
                type="button"
                aria-current="true"
                className="w-full border-l-4 border-primary bg-card px-5 py-3 text-left"
              >
                <span className="block font-medium">{selected}</span>
                <span className="block text-sm text-muted-foreground">No messages yet</span>
              </button>
            </li>
          )}
          {conversations.map((conversation) => {
            const isSelected = conversation.username === selected
            return (
              <li key={conversation.username}>
                <button
                  type="button"
                  onClick={() => openConversation(conversation.username)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`w-full border-l-4 px-5 py-3 text-left hover:bg-card ${
                    isSelected ? 'border-primary bg-card' : 'border-transparent'
                  }`}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium">{conversation.username}</span>
                      <UnreadBadge count={conversation.unreadCount} />
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{formatTime(conversation.lastMessageAt)}</span>
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {conversation.lastMessageFromMe ? 'You: ' : ''}{conversation.lastMessageText}
                  </span>
                </button>
              </li>
            )
          })}
          {conversations.length === 0 && !showPendingEntry && !listError && (
            <li className="px-5 py-4 text-sm text-muted-foreground">
              No conversations yet. Click + to start one.
            </li>
          )}
        </ul>
      </aside>

      <section className="flex min-h-[24rem] flex-1 flex-col" aria-label="Conversation">
        {selected ? (
          <>
            <header className="border-b border-border px-5 py-4">
              <h2 className="text-lg">
                <Link to={`/profile/${encodeURIComponent(selected)}`} className="hover:text-foreground">{selected}</Link>
              </h2>
              <p className="text-sm text-muted-foreground">@{selected}</p>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
              {threadLoading && <p className="text-sm text-muted-foreground">Loading messages…</p>}
              {threadError && <p role="alert" className="text-sm text-danger">{threadError}</p>}
              {!threadLoading && !threadError && messages.length === 0 && (
                <p className="text-sm text-muted-foreground">No messages yet. Say hello!</p>
              )}
              {messages.map((message) => {
                const sent = message.senderUsername !== selected
                return (
                  <div key={message.messageId} className={`flex ${sent ? 'justify-end' : 'justify-start'}`}>
                    <div
                      data-message-side={sent ? 'sent' : 'received'}
                      className={`max-w-[75%] rounded-lg px-4 py-2 ${
                        sent ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
                      }`}
                    >
                      <p className="whitespace-pre-wrap break-words">{message.messageText}</p>
                      <p className="mt-1 text-xs opacity-70">{formatTime(message.createdAt)}</p>
                    </div>
                  </div>
                )
              })}
              <div ref={threadEndRef} />
            </div>

            <form onSubmit={handleSend} className="border-t border-border px-5 py-4" noValidate>
              {sendError && (
                <p role="alert" className="aha-error mb-2 text-sm text-danger">{sendError}</p>
              )}
              <div className="flex items-center gap-3">
                <input
                  type="text"
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder="Write a message..."
                  aria-label="Write a message"
                  maxLength={2000}
                  className="flex-1 rounded-lg border border-border bg-background px-4 py-2 focus-visible:outline-2 focus-visible:outline-primary"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="rounded-lg bg-primary px-5 py-2 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  Send
                </button>
              </div>
            </form>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center px-6 text-center">
            <p className="text-muted-foreground">Select a conversation, or click + to start a new one.</p>
          </div>
        )}
      </section>

      {modalOpen && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 px-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeModal()
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-message-title"
            className="relative w-full max-w-md rounded-lg border border-border bg-background p-6 shadow-lg"
          >
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close"
              className="absolute right-4 top-4 text-xl leading-none text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
            >
              ×
            </button>
            <h2 id="new-message-title" className="text-xl">New Message</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Enter an author's username or handle to start a conversation.
            </p>
            <form onSubmit={handleStartConversation} className="mt-4" noValidate>
              <label htmlFor="send-to" className="mb-1 block text-sm font-medium">Send to</label>
              <input
                id="send-to"
                ref={recipientInputRef}
                type="text"
                value={recipient}
                onChange={(event) => setRecipient(event.target.value)}
                autoComplete="off"
                aria-autocomplete="list"
                aria-invalid={recipientError ? 'true' : undefined}
                aria-describedby={recipientError ? 'send-to-error' : undefined}
                className="w-full rounded-lg border border-border bg-background px-4 py-2 focus-visible:outline-2 focus-visible:outline-primary"
              />
              {suggestions.length > 0 && (
                <ul aria-label="Suggested users" className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border bg-background">
                  {suggestions.map((username) => (
                    <li key={username}>
                      <button
                        type="button"
                        onClick={() => pickSuggestion(username)}
                        className="w-full px-4 py-2 text-left hover:bg-card focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {username}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {recipientError && (
                <p id="send-to-error" role="alert" className="aha-error mt-2 text-sm text-danger">
                  {recipientError}
                </p>
              )}
              <button
                type="submit"
                disabled={starting}
                className="mt-4 w-full rounded-lg bg-primary px-5 py-2 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Start Conversation
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}