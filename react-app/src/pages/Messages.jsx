import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { useAuth } from '../context/useAuth.js'
import { getConversations, getMessages, searchUsers, sendMessage } from '../lib/messageRepository.js'
import { createGroupConversation, getGroupConversations, getGroupMessages, sendGroupMessage } from '../lib/groupMessageRepository.js'
import { useTranslation } from 'react-i18next'

const button = 'rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
const input = 'w-full rounded-lg border border-border bg-background px-4 py-2 focus-visible:outline-2 focus-visible:outline-primary'
const keyOf = (thread) => !thread ? '' : thread.kind === 'direct' ? 'direct:' + thread.username.toLowerCase() : 'group:' + String(thread.conversationId)
const others = (thread, me) => thread.participantUsernames.filter((name) => name.toLowerCase() !== me?.toLowerCase()).join(', ')
const titleOf = (thread, me) => thread.kind === 'direct' ? thread.username : others(thread, me)
const loadThread = (thread) => thread.kind === 'direct' ? getMessages(thread.username) : getGroupMessages(thread.conversationId)
const messageError = (text, t) => !text.trim() ? t('messages.emptyMessage') : Array.from(text.trim()).length > 2000 ? t('messages.messageTooLong') : ''

function formatTime(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  return date.toDateString() === new Date().toDateString() ? time : `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}, ${time}`
}

export default function Messages() {
  const { t } = useTranslation()
  const me = useAuth()?.username ?? null
  const outlet = useOutletContext()
  const refreshBadges = outlet?.refreshConversations
  const [directs, setDirects] = useState([])
  const [groups, setGroups] = useState([])
  const [listErrors, setListErrors] = useState({})
  const [listsLoading, setListsLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [threadError, setThreadError] = useState('')
  const [threadLoading, setThreadLoading] = useState(false)
  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [recipient, setRecipient] = useState('')
  const [recipients, setRecipients] = useState([])
  const [initialMessage, setInitialMessage] = useState('')
  const [recipientError, setRecipientError] = useState('')
  const [creationError, setCreationError] = useState('')
  const [starting, setStarting] = useState(false)
  const [suggestions, setSuggestions] = useState([])
  const [searchState, setSearchState] = useState('idle')
  const recipientInputRef = useRef(null)
  const dialogRef = useRef(null)
  const newButtonRef = useRef(null)
  const threadEndRef = useRef(null)
  const selectedRef = useRef(null)
  const mounted = useRef(true)
  const sendingRef = useRef(false)
  const startingRef = useRef(false)
  const listGeneration = useRef(0)
  const threadGeneration = useRef(0)
  const listBusy = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; threadGeneration.current += 1; listGeneration.current += 1 }
  }, [])

  const loadConversations = useCallback(async () => {
    if (listBusy.current) return
    listBusy.current = true
    const generation = listGeneration.current
    try {
      const [direct, group] = await Promise.allSettled([getConversations(), getGroupConversations()])
      if (!mounted.current || generation !== listGeneration.current) return
      const errors = {}
      if (direct.status === 'fulfilled') {
        setDirects(direct.value.map(thread => ({ ...thread, kind: 'direct' })))
      } else errors.direct = direct.reason?.message || t('messages.loadDirectError')
      if (group.status === 'fulfilled') {
        setGroups(group.value.map(thread => ({ ...thread, kind: 'group' })))
      } else errors.group = group.reason?.message || t('messages.loadGroupError')
      setListErrors(errors)
      setListsLoading(false)
    } finally {
      listBusy.current = false
      if (mounted.current && generation !== listGeneration.current) loadConversations()
    }
  }, [t])

  useEffect(() => { loadConversations() }, [loadConversations])
  useEffect(() => { threadEndRef.current?.scrollIntoView?.({ block: 'end' }) }, [messages])

  function closeModal() {
    if (startingRef.current) return
    setModalOpen(false)
    setSuggestions([])
    newButtonRef.current?.focus()
  }

  useEffect(() => {
    if (!modalOpen) return undefined
    recipientInputRef.current?.focus()
    function onKeyDown(event) {
      if (event.key === 'Escape' && !startingRef.current) {
        event.preventDefault()
        setModalOpen(false)
        newButtonRef.current?.focus()
      }
      if (event.key !== 'Tab') return
      const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex="0"]')]
      if (!controls.length) { event.preventDefault(); dialogRef.current.focus(); return }
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [modalOpen])

  useEffect(() => {
    const text = recipient.trim().replace(/^@/, '')
    setSuggestions([])
    if (!modalOpen || !text || starting) { setSearchState('idle'); return undefined }
    let cancelled = false
    setSearchState('loading')
    const timer = setTimeout(async () => {
      try {
        const names = await searchUsers(text)
        if (!cancelled) {
          setSuggestions(names.filter((name) => name.toLowerCase() !== me?.toLowerCase()))
          setSearchState('ready')
        }
      } catch {
        if (!cancelled) setSearchState('error')
      }
    }, 250)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [recipient, modalOpen, me, starting])

  useEffect(() => {
    let stopped = false
    let busy = false
    const timer = setInterval(async () => {
      if (busy || document.hidden || sendingRef.current || startingRef.current) return
      busy = true
      const current = selectedRef.current
      const generation = threadGeneration.current
      try {
        await loadConversations()
        if (!current) return
        const fresh = await loadThread(current)
        if (!stopped && mounted.current && generation === threadGeneration.current && !sendingRef.current) {
          setMessages(fresh)
          setThreadError('')
          if (current.kind === 'direct') refreshBadges?.()
        }
      } catch { /* Keep the current thread on transient polling failures. */ }
      finally { busy = false }
    }, 5000)
    return () => { stopped = true; clearInterval(timer) }
  }, [loadConversations, refreshBadges])

  function selectThread(thread, initialMessages = []) {
    threadGeneration.current += 1
    selectedRef.current = thread
    setSelected(thread)
    setMessages(initialMessages)
    setThreadError('')
    setThreadLoading(false)
    setSendError('')
    setDraft('')
  }

  async function openConversation(thread) {
    if (sendingRef.current) return
    selectThread(thread)
    const generation = threadGeneration.current
    setThreadLoading(true)
    try {
      const loaded = await loadThread(thread)
      if (mounted.current && generation === threadGeneration.current) {
        setMessages(loaded)
        if (thread.kind === 'direct') { loadConversations(); refreshBadges?.() }
      }
    } catch (error) {
      if (mounted.current && generation === threadGeneration.current) setThreadError(error.message)
    } finally {
      if (mounted.current && generation === threadGeneration.current) setThreadLoading(false)
    }
  }

  function openModal() {
    setRecipient('')
    setRecipients([])
    setInitialMessage('')
    setRecipientError('')
    setCreationError('')
    setSuggestions([])
    setModalOpen(true)
  }

  function pickSuggestion(username) {
    setRecipients((old) => old.some((name) => name.toLowerCase() === username.toLowerCase()) ? old : [...old, username])
    setRecipient('')
    setRecipientError('')
    recipientInputRef.current?.focus()
  }

  async function handleStart(event) {
    event.preventDefault()
    if (startingRef.current) return
    setRecipientError('')
    setCreationError('')
    if (!recipients.length) { setRecipientError(t('messages.recipientRequired')); return }
    const error = messageError(initialMessage, t)
    if (error) { setCreationError(error); return }
    startingRef.current = true
    setStarting(true)
    try {
      const text = initialMessage.trim()
      let thread, initialMessages
      if (recipients.length === 1) {
        const existing = await getMessages(recipients[0])
        const result = await sendMessage(recipients[0], text)
        initialMessages = [...existing.filter(item => String(item.messageId) !== String(result.messageId)), result]
        thread = { kind: 'direct', username: recipients[0], lastMessageText: text,
          lastMessageAt: result.createdAt || new Date().toISOString(), lastMessageFromMe: true, unreadCount: 0 }
      } else {
        const result = await createGroupConversation(recipients, text)
        initialMessages = [result.message]
        thread = { ...result.conversation, kind: 'group' }
      }
      if (!mounted.current) return
      listGeneration.current += 1
      const updateList = thread.kind === 'direct' ? setDirects : setGroups
      updateList(old => [thread, ...old.filter(item => keyOf(item) !== keyOf(thread))])
      setListErrors(old => ({ ...old, [thread.kind]: '' }))
      selectThread(thread, initialMessages)
      if (thread.kind === 'direct') refreshBadges?.()
      setModalOpen(false)
      newButtonRef.current?.focus()
    } catch (error) {
      if (mounted.current) {
        setCreationError(error.message || t('messages.startError'))
      }
    } finally {
      startingRef.current = false
      if (mounted.current) setStarting(false)
    }
  }

  // Enter sends the message, Shift+Enter starts a new line.
  function sendOnEnter(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    if (!event.repeat && !threadLoading && event.currentTarget.value.trim()) event.currentTarget.form.requestSubmit()
  }

  async function handleSend(event) {
    event.preventDefault()
    const current = selectedRef.current
    if (!current || sendingRef.current) return
    const error = messageError(draft, t)
    if (error) { setSendError(error); return }
    sendingRef.current = true
    threadGeneration.current += 1
    const generation = threadGeneration.current
    setSending(true)
    setSendError('')
    try {
      const message = current.kind === 'direct'
        ? await sendMessage(current.username, draft.trim())
        : await sendGroupMessage(current.conversationId, draft.trim())
      if (!mounted.current || generation !== threadGeneration.current) return
      setMessages((old) => [...old.filter((item) => String(item.messageId) !== String(message.messageId)), message])
      listGeneration.current += 1
      const updateList = current.kind === 'direct' ? setDirects : setGroups
      updateList((old) => old.map((item) => keyOf(item) === keyOf(current) ? {
        ...item, lastMessageText: message.messageText, lastMessageAt: message.createdAt || new Date().toISOString(), lastMessageFromMe: true,
      } : item))
      if (mounted.current && generation === threadGeneration.current) setDraft('')
      loadConversations()
      if (current.kind === 'direct') refreshBadges?.()
    } catch (caught) {
      if (mounted.current && generation === threadGeneration.current) setSendError(caught.message || t('messages.sendError'))
    } finally {
      sendingRef.current = false
      if (mounted.current) setSending(false)
    }
  }

  const conversations = [...directs, ...groups].sort((a, b) => String(b.lastMessageAt || '').localeCompare(String(a.lastMessageAt || '')))

  return (
    <div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
      <aside className="flex w-full flex-col border-b border-border md:w-80 md:border-b-0 md:border-r" aria-label={t('messages.conversations')}>
        <div className="flex items-center justify-between px-5 py-4">
          <h1 className="text-2xl">{t('navigation.messages')}</h1>
          <button ref={newButtonRef} type="button" onClick={openModal} disabled={sending} aria-label={t('messages.newMessage')}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary bg-primary p-0 text-xl font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">+</button>
        </div>
        {Object.entries(listErrors).map(([kind, error]) => error && <p key={kind} role="alert" className="mx-5 mb-3 text-sm text-danger">{t(kind === 'group' ? 'messages.groups' : 'messages.directMessages')}{error}</p>)}
        {listsLoading && <p role="status" className="px-5 text-sm text-muted-foreground">{t('messages.loadingConversations')}</p>}
        <ul className="flex-1 overflow-y-auto">
          {conversations.map((conversation) => (
            <li key={keyOf(conversation)}>
              <button type="button" disabled={sending} onClick={() => openConversation(conversation)} aria-label={t(conversation.kind === 'direct' ? 'messages.directLabel' : 'messages.groupLabel', { name: titleOf(conversation, me) })} aria-current={keyOf(conversation) === keyOf(selected) ? 'true' : undefined}
                className={`w-full border-l-4 px-5 py-3 text-left hover:bg-card disabled:opacity-60 ${keyOf(conversation) === keyOf(selected) ? 'border-primary bg-card' : 'border-transparent'}`}>
                <span className="text-xs font-semibold text-muted-foreground">{t(conversation.kind === 'direct' ? 'messages.direct' : 'messages.group')}</span>
                <span className="flex items-baseline justify-between gap-3"><span className="min-w-0 break-words font-medium">{titleOf(conversation, me)}
                  {conversation.kind === 'direct' && conversation.unreadCount > 0 && <span className="ml-2 inline-flex rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground" aria-label={t('navigation.unreadMessages', { count: conversation.unreadCount })}>{conversation.unreadCount}</span>}
                </span><span className="shrink-0 text-xs text-muted-foreground">{formatTime(conversation.lastMessageAt)}</span></span>
                <span className="block truncate text-sm text-muted-foreground">{conversation.lastMessageFromMe ? t('messages.you') : ''}{conversation.lastMessageText}</span>
              </button>
            </li>
          ))}
          {!listsLoading && !conversations.length && !Object.values(listErrors).some(Boolean) && <li className="px-5 py-4 text-sm text-muted-foreground">{t('messages.noConversationsYetClickToStartOne')}</li>}
        </ul>
      </aside>
      <section className="flex min-h-[24rem] min-w-0 flex-1 flex-col" aria-label={t('messages.conversation')}>
        {selected ? <>
          <header className="border-b border-border px-5 py-4">
            <h2 className="break-words text-lg">{selected.kind === 'direct'
              ? <Link to={'/profile/' + encodeURIComponent(selected.username)} className="hover:text-foreground">{selected.username}</Link>
              : titleOf(selected, me)}</h2>
            <p className="text-sm text-muted-foreground">{selected.kind === 'direct'
              ? '@' + selected.username : t('messages.groupParticipants', { count: selected.participantUsernames.length })}</p>
          </header>
          <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4" aria-live="polite" aria-relevant="additions">
            {threadLoading && <p role="status" className="text-sm text-muted-foreground">{t('messages.loadingMessages')}</p>}
            {threadError && <p role="alert" className="text-sm text-danger">{threadError}</p>}
            {!threadLoading && !threadError && !messages.length && <p className="text-sm text-muted-foreground">{t('messages.noMessagesYetSayHello')}</p>}
            {messages.map((message) => {
              const sent = message.senderUsername.toLowerCase() === me?.toLowerCase()
              return <div key={message.messageId} className={`flex ${sent ? 'justify-end' : 'justify-start'}`}><div data-message-side={sent ? 'sent' : 'received'} className={`min-w-0 max-w-[85%] rounded-lg px-4 py-2 sm:max-w-[75%] ${sent ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}>
                <p className="mb-1 text-xs font-semibold">{message.senderUsername}</p>
                <p className="whitespace-pre-wrap break-words">{message.messageText}</p>
                <p className="mt-1 text-xs opacity-70">{formatTime(message.createdAt)}</p>
              </div></div>
            })}
            <div ref={threadEndRef} />
          </div>
          <form onSubmit={handleSend} noValidate className="border-t border-border px-5 py-4">
            {sendError && <p id="thread-send-error" role="alert" className="aha-error mb-2 text-sm text-danger">{sendError}</p>}
            <div className="flex items-end gap-3"><textarea aria-label={t('messages.writeAMessage')} aria-describedby={sendError ? 'thread-send-error' : undefined} rows={2} value={draft} readOnly={sending} onKeyDown={sendOnEnter} onChange={(event) => { setDraft(event.target.value); setSendError('') }} placeholder={t('messages.writeAMessage2')} className={`${input} min-w-0 flex-1`} /><button type="submit" disabled={sending || threadLoading} className={button}>{sending ? t('common.sending') : t('common.send')}</button></div>
          </form>
        </> : <div className="flex flex-1 items-center justify-center px-6 text-center"><p className="text-muted-foreground">{t('messages.selectAConversationOrClickToStartA')}</p></div>}
      </section>
      {modalOpen && <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 px-4" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal() }}>
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="new-message-title" tabIndex={-1} aria-busy={starting} className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-background p-6 shadow-lg">
          <button type="button" onClick={closeModal} disabled={starting} aria-label={t('common.close')} className="absolute right-4 top-4 rounded border border-border px-2 py-1 text-lg disabled:opacity-60">×</button>
          <h2 id="new-message-title" className="pr-8 text-xl">{t('messages.newMessage2')}</h2>
          <p className="mt-3 text-sm text-muted-foreground">{t('messages.selectOneAuthorForADirectMessageOr')}</p>
          <form onSubmit={handleStart} noValidate className="mt-4">
            <label htmlFor="send-to" className="mb-1 block text-sm font-medium">{t('messages.sendTo')}</label>
            <input id="send-to" ref={recipientInputRef} type="text" autoComplete="off" value={recipient} disabled={starting} maxLength={100} aria-invalid={Boolean(recipientError)} aria-describedby={recipientError ? 'send-to-error' : undefined} className={input} onChange={(event) => { setRecipient(event.target.value); setRecipientError(''); setSuggestions([]) }} />
            {searchState === 'loading' && <p role="status" className="mt-2 text-sm text-muted-foreground">{t('collaborationPanel.searching')}</p>}
            {searchState === 'error' && <p role="alert" className="mt-2 text-sm text-danger">{t('messages.unableToSearchUsersEditTheSearchTo')}</p>}
            {searchState === 'ready' && !suggestions.length && <p role="status" className="mt-2 text-sm text-muted-foreground">{t('messages.noUsersFound')}</p>}
            {!!suggestions.length && <ul aria-label={t('messages.suggestedUsers')} className="mt-2 max-h-48 overflow-y-auto rounded-lg border border-border">
              {suggestions.map((username) => {
                const picked = recipients.some((name) => name.toLowerCase() === username.toLowerCase())
                return <li key={username}><button type="button" disabled={starting} aria-pressed={picked} onClick={() => pickSuggestion(username)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left hover:bg-card focus-visible:outline-2 focus-visible:outline-primary"><span>{username}</span><span className="rounded border border-border px-2 py-1 text-xs">{t(picked ? 'messages.selected' : 'messages.add')}</span></button></li>
              })}
            </ul>}
            <>
              <ul aria-label={t('messages.selectedRecipients')} className="mt-3 flex flex-wrap gap-2">{recipients.map((username) => <li key={username} className="flex max-w-full items-center gap-2 rounded-lg border border-primary bg-card px-3 py-1"><span className="break-all">{username}</span><button type="button" disabled={starting} aria-label={t('messages.removeRecipient', { username })} className="rounded border border-border px-2 py-1 hover:bg-muted" onClick={() => setRecipients((old) => old.filter((name) => name !== username))}>×</button></li>)}</ul>
              <p className="mt-2 text-xs text-muted-foreground">{t('messages.recipientsSelected', { count: recipients.length })}</p>
            </>
            {recipientError && <p id="send-to-error" role="alert" className="aha-error mt-2 text-sm text-danger">{recipientError}</p>}
            <div className="mt-4"><label htmlFor="group-message" className="mb-1 block text-sm font-medium">{t('messages.message')}</label><textarea id="group-message" aria-label={t('messages.message')} rows={4} disabled={starting} value={initialMessage} aria-invalid={Boolean(creationError)} aria-describedby={creationError ? 'create-group-error' : undefined} onKeyDown={sendOnEnter} onChange={(event) => { setInitialMessage(event.target.value); setCreationError('') }} className={input} placeholder={t('messages.writeAMessage2')} /><p className="mt-1 text-xs text-muted-foreground">{Array.from(initialMessage).length}{t('messages.2000Characters')}</p>{creationError && <p id="create-group-error" role="alert" className="aha-error mt-2 text-sm text-danger">{creationError}</p>}</div>
            <button type="submit" disabled={starting} className={`${button} mt-4 w-full`}>{starting ? t('common.sending') : t('common.send')}</button>
          </form>
        </div>
      </div>}
    </div>
  )
}
