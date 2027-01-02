import { ComputerContext, Modal, sleep, UtilsContext, useWalletSession } from '@bitcoin-computer/components'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, RefreshCw, Send, UserPlus } from 'lucide-react'

import { VITE_CHAT_MOD_SPEC } from '../constants/modSpecs'
import { ChatSc, MESSAGE_CAP, ownersForKeys } from '../contracts/chat'
import {
  canReadChat,
  isDecryptionFailure,
  isPrivateChat,
  MAX_WRITERS,
  readerCount,
  writerKeys,
} from '../lib/chat-access'
import { PrivateChatMark } from './ChatPrivacy'
import { chatErrorMessage, ensureWallet } from '../lib/chat-error'
import { publishSegment } from '../lib/chat-segment'
import {
  buildThread,
  channelInitials,
  formatClock,
  messageInitials,
  participantLabel,
  readMessages,
  timeDateTime,
  type ChatMessage,
} from '../lib/chat-display'
import { SmartContract } from '@bitcoin-computer/lib'
import { ChatAvatar } from './ChatAvatar'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'

const addUserModal = 'add-user-modal'

// The invite modal receives only the chat, so the open thread registers the follow-up.
let onSegmentCreated: ((id: string) => void) | null = null

function AddUserToChat(chatObj?: SmartContract<typeof ChatSc>) {
  const computer = useContext(ComputerContext)
  const session = useWalletSession()
  const [publicKey, setPublicKey] = useState('')
  const [creating, setCreating] = useState(false)
  const { toast } = UtilsContext.useUtilsComponents()
  const writerTotal = chatObj ? writerKeys(chatObj).length : 0
  const atWriterLimit = writerTotal >= MAX_WRITERS

  const inviteUser = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    if (!chatObj) return
    if (atWriterLimit) {
      toast.error('A chat can have at most 15 writers.')
      return
    }
    try {
      setCreating(true)
      ensureWallet(session)
      const key = publicKey.trim()
      const readers = chatObj._readers
      const writers = writerKeys(chatObj)
      // A new reader gets a fresh segment. The previous head stays encrypted for the old readers.
      if (Array.isArray(readers) && !readers.includes(key)) {
        if (!writers.includes(key) && writers.length >= MAX_WRITERS) {
          toast.error('A chat can have at most 15 writers.')
          return
        }
        const nextWriters = writers.includes(key) ? writers : [...writers, key]
        const created = await publishSegment(computer, VITE_CHAT_MOD_SPEC, chatObj._rev, {
          channelName: chatObj.channelName ?? '',
          messages: [],
          owners: ownersForKeys(nextWriters),
          readers: [...readers, key],
        })
        setPublicKey('')
        toast.success('User added to the chat')
        Modal.hideModal(addUserModal)
        if (created._id) onSegmentCreated?.(created._id)
        return
      }
      await chatObj.invite(key)
      setPublicKey('')
      toast.success('User added to the chat')
      Modal.hideModal(addUserModal)
    } catch (err) {
      toast.error(chatErrorMessage(err))
    } finally {
      setCreating(false)
    }
  }

  return (
    <form onSubmit={inviteUser} className="grid gap-4 p-4 md:p-5">
      <div className="grid gap-2">
        <Label htmlFor="invite-public-key">Invite a User</Label>
        <Input
          type="text"
          id="invite-public-key"
          className="font-mono"
          value={publicKey}
          onChange={(e) => setPublicKey(e.target.value)}
          placeholder="Public key"
          autoComplete="off"
          spellCheck={false}
          required
        />
        <p className="text-xs text-muted-foreground">
          {writerTotal} of {MAX_WRITERS} writers. Invited people can read and post.
        </p>
        {atWriterLimit ? (
          <p className="text-sm text-destructive" role="alert">
            This chat already has 15 writers.
          </p>
        ) : null}
      </div>
      <Button type="submit" disabled={creating || publicKey.trim() === '' || atWriterLimit}>
        Invite
      </Button>
    </form>
  )
}

const ChatHeader = ({
  channelName,
  participantCount,
  canInvite,
  refreshing,
  refreshChat,
  chatObj,
}: {
  channelName?: string
  participantCount: number
  canInvite: boolean
  refreshing: boolean
  refreshChat: () => Promise<void>
  chatObj: SmartContract<typeof ChatSc>
}) => {
  const navigate = useNavigate()
  const [addUserToChat, setAddUserToChat] = useState<SmartContract<typeof ChatSc>>()
  const name = channelName?.trim() || 'Chat'

  const addUser = (chat: SmartContract<typeof ChatSc>) => {
    setAddUserToChat(chat)
    // Open on the next turn so this click is not treated as an outside press.
    window.setTimeout(() => Modal.showModal(addUserModal), 0)
  }

  return (
    <header className="flex h-16 shrink-0 items-center gap-1 border-b border-border bg-card px-2 sm:gap-2 sm:px-3">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground lg:hidden"
        onClick={() => navigate('/chats')}
        aria-label="Back to chats"
      >
        <ChevronLeft />
      </Button>
      <ChatAvatar label={channelInitials(name)} size="md" />
      <div className="min-w-0 flex-1 px-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="truncate text-base font-semibold text-foreground">{name}</h2>
          {isPrivateChat(chatObj) ? <PrivateChatMark /> : null}
        </div>
        <p className="truncate text-xs text-muted-foreground">
          {participantLabel(participantCount)}
        </p>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        onClick={() => void refreshChat()}
        aria-label="Refresh chat"
        disabled={refreshing}
      >
        <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="text-muted-foreground"
        onClick={() => addUser(chatObj)}
        aria-label="Add user"
        title={canInvite ? 'Invite someone' : 'Only owners can invite'}
        disabled={!canInvite}
      >
        <UserPlus />
      </Button>
      <Modal.Component
        title={'Add new user to chat'}
        content={AddUserToChat}
        id={addUserModal}
        contentData={addUserToChat}
      />
    </header>
  )
}

const ChatInput = ({
  disabled,
  refreshChat,
  chatId,
  onWillSend,
  onSegment,
}: {
  chatId: string
  disabled: boolean
  refreshChat: () => Promise<void>
  onWillSend: () => void
  onSegment: (id: string) => void
}) => {
  const computer = useContext(ComputerContext)
  const session = useWalletSession()
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const { toast, showLoader } = UtilsContext.useUtilsComponents()
  const trimmed = message.trim()

  const sendMessage = async () => {
    if (!trimmed || sending || disabled) return
    try {
      setSending(true)
      onWillSend()
      showLoader(true)
      ensureWallet(session)
      const latestRev = await computer.latest(chatId)
      const chatObj = await computer.sync<typeof ChatSc>(latestRev)
      if ((chatObj.messages?.length ?? 0) >= MESSAGE_CAP) {
        const owners = chatObj._owners
        const created = await publishSegment(computer, VITE_CHAT_MOD_SPEC, latestRev, {
          channelName: chatObj.channelName ?? '',
          messages: [trimmed],
          owners: Array.isArray(owners) ? [...owners] : owners,
          ...(Array.isArray(chatObj._readers) ? { readers: [...chatObj._readers] } : {}),
        })
        if (created._id) onSegment(created._id)
      } else {
        await chatObj.post(trimmed)
      }
      await sleep(2000)
      await refreshChat()
      setMessage('')
    } catch (error) {
      toast.error(chatErrorMessage(error))
    } finally {
      showLoader(false)
      setSending(false)
    }
  }

  return (
    <form
      className="shrink-0 border-t border-border bg-card px-3 py-2.5 [padding-bottom:max(0.625rem,env(safe-area-inset-bottom))]"
      onSubmit={(e) => {
        e.preventDefault()
        void sendMessage()
      }}
    >
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
        <Input
          type="text"
          className="h-9 flex-1 rounded-full px-4"
          placeholder={disabled ? "You don't have access" : 'Message'}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={disabled || sending}
          aria-label="Message"
          enterKeyHint="send"
          autoComplete="off"
        />
        <Button
          type="submit"
          size="icon-lg"
          className="rounded-full"
          disabled={sending || disabled || trimmed === ''}
          aria-label="Send message"
        >
          <Send />
        </Button>
      </div>
    </form>
  )
}

function MessagePane({
  messages,
  selfKey,
  stickRef,
  hasMore,
  loadingMore,
  onLoadMore,
}: {
  messages: ChatMessage[]
  selfKey: string
  stickRef: { current: boolean }
  hasMore: boolean
  loadingMore: boolean
  onLoadMore: () => void
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const countRef = useRef(0)
  const heightRef = useRef(0)
  const last = messages[messages.length - 1]
  const contentKey = `${messages.length}:${last?.time ?? ''}:${last?.text ?? ''}:${hasMore}`
  const items = buildThread(messages, selfKey)

  useEffect(() => {
    const root = scrollerRef.current
    const viewport = root?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]')
    if (!viewport) return

    const onScroll = () => {
      const distance = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight
      stickRef.current = distance < 80
    }
    viewport.addEventListener('scroll', onScroll, { passive: true })

    let frame = 0
    const prepended = countRef.current > 0 && messages.length > countRef.current && !stickRef.current
    if (prepended) {
      const delta = viewport.scrollHeight - heightRef.current
      if (delta > 0) viewport.scrollTop += delta
    } else if (stickRef.current) {
      frame = requestAnimationFrame(() => {
        viewport.scrollTop = viewport.scrollHeight
      })
    }
    countRef.current = messages.length
    heightRef.current = viewport.scrollHeight

    return () => {
      viewport.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [contentKey, messages.length, stickRef])

  return (
    <div
      ref={scrollerRef}
      className="chat-scroll relative min-h-0 flex-1 bg-muted dark:bg-background"
    >
      {messages.length === 0 && !hasMore ? (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          <p className="text-center text-sm text-muted-foreground">No messages yet. Say hello.</p>
        </div>
      ) : (
        <ScrollArea className="absolute inset-0">
          <div className="flex flex-col px-3 py-2" role="log" aria-label="Messages">
            {hasMore ? (
              <div className="flex justify-center py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onLoadMore}
                  disabled={loadingMore}
                >
                  {loadingMore ? 'Loading…' : 'Load more'}
                </Button>
              </div>
            ) : null}
            {messages.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">No messages yet. Say hello.</p>
            ) : null}
            {items.map((item) => {
              if (item.kind === 'day') {
                return (
                  <div key={item.key} className="my-3 flex justify-center">
                    <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                      {item.label}
                    </span>
                  </div>
                )
              }

              const clock = formatClock(item.message.time)
              const dateTime = timeDateTime(item.message.time)
              return (
                <div
                  key={item.key}
                  className={cn(
                    'flex items-end gap-2',
                    item.mine ? 'justify-end' : 'justify-start',
                    item.grouped ? 'mt-0.5' : 'mt-2',
                  )}
                >
                  {!item.mine ? (
                    <div className="w-8 shrink-0">
                      {item.showAvatar ? (
                        <ChatAvatar
                          label={messageInitials(item.message.publicKey)}
                          seed={item.message.publicKey || item.message.text}
                          size="sm"
                          title={item.message.publicKey || undefined}
                        />
                      ) : null}
                    </div>
                  ) : null}
                  <div
                    className={cn(
                      'max-w-[min(78%,28rem)] rounded-lg px-3 py-1.5',
                      item.mine
                        ? 'bg-primary text-primary-foreground'
                        : 'border border-border bg-card text-card-foreground',
                      item.tail && item.mine && 'rounded-br-sm',
                      item.tail && !item.mine && 'rounded-bl-sm',
                    )}
                  >
                    <p className="text-sm leading-snug whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {item.message.text}
                    </p>
                    {clock ? (
                      <time
                        className={cn(
                          'mt-1 block text-right text-xs leading-none',
                          item.mine ? 'text-primary-foreground/75' : 'text-muted-foreground',
                        )}
                        dateTime={dateTime}
                      >
                        {clock}
                      </time>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        </ScrollArea>
      )}
    </div>
  )
}

function AccessState({
  title,
  body,
  alert,
  refreshing,
  onRefresh,
}: {
  title: string
  body?: string
  alert?: boolean
  refreshing: boolean
  onRefresh: () => Promise<void>
}) {
  const navigate = useNavigate()

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      <header className="flex h-16 shrink-0 items-center gap-1 border-b border-border bg-card px-2 sm:px-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground lg:hidden"
          onClick={() => navigate('/chats')}
          aria-label="Back to chats"
        >
          <ChevronLeft />
        </Button>
        <div className="min-w-0 flex-1 px-1">
          <h2 className="truncate text-base font-semibold text-foreground">{title}</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="text-muted-foreground"
          onClick={() => void onRefresh()}
          aria-label="Refresh chat"
          disabled={refreshing}
        >
          <RefreshCw className={refreshing ? 'animate-spin' : undefined} />
        </Button>
      </header>
      <div className="flex flex-1 items-center justify-center bg-muted p-6 text-center dark:bg-background">
        <p
          className={alert ? 'text-sm text-destructive' : 'max-w-xs text-sm text-muted-foreground'}
          role={alert ? 'alert' : 'status'}
        >
          {body ?? title}
        </p>
      </div>
    </div>
  )
}

type ChatAccessState = 'loading' | 'open' | 'private' | 'invalid'

type SegmentView = {
  id: string
  messages: ChatMessage[]
  prev?: string
}

function segmentView(synced: {
  _id?: string
  _rev?: string
  messages?: string[]
  prev?: string
}): SegmentView {
  const prev = typeof synced.prev === 'string' && synced.prev !== '' ? synced.prev : undefined
  return {
    id: synced._id || synced._rev || 'head',
    messages: readMessages(synced.messages),
    prev,
  }
}

export function Chat({ chatId }: { chatId: string }) {
  const computer = useContext(ComputerContext)
  const navigate = useNavigate()
  const { toast } = UtilsContext.useUtilsComponents()
  const [chatObj, setChatObj] = useState<SmartContract<typeof ChatSc> | null>(null)
  const [segments, setSegments] = useState<SegmentView[]>([])
  const [access, setAccess] = useState<ChatAccessState>('loading')
  const [refreshing, setRefreshing] = useState(false)
  const [loadingOlder, setLoadingOlder] = useState(false)
  const stickRef = useRef(true)
  const hasChat = useRef(false)
  const mounted = useRef(true)

  const refreshChat = useCallback(async () => {
    try {
      const latestRev = await computer.latest(chatId)
      const synced = await computer.sync<typeof ChatSc>(latestRev)
      if (!mounted.current) return
      if (!canReadChat(synced, computer.getPublicKey())) {
        hasChat.current = false
        setChatObj(null)
        setSegments([])
        setAccess('private')
        return
      }
      hasChat.current = true
      setAccess('open')
      setChatObj(synced)
      const view = segmentView(synced)
      setSegments((current) => [...current.filter((segment) => segment.id !== view.id), view])
    } catch (err) {
      if (!mounted.current) return
      if (isDecryptionFailure(err)) {
        hasChat.current = false
        setChatObj(null)
        setSegments([])
        setAccess('private')
        return
      }
      if (!hasChat.current) {
        setAccess((current) => (current === 'private' ? current : 'invalid'))
      }
    }
  }, [chatId, computer])

  const refreshFromHeader = useCallback(async () => {
    setRefreshing(true)
    try {
      await refreshChat()
    } finally {
      if (mounted.current) setRefreshing(false)
    }
  }, [refreshChat])

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    void refreshChat()
  }, [refreshChat])

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    let cancelled = false

    const subscribeToChatUpdates = async () => {
      if (!chatId) return
      unsubscribe = await computer.subscribe(
        chatId,
        async () => {
          if (!cancelled) await refreshChat()
        },
        (error) => console.error('Chat SSE error:', error),
      )
    }
    void subscribeToChatUpdates()

    return () => {
      cancelled = true
      if (unsubscribe) unsubscribe()
    }
  }, [chatId, computer, refreshChat])

  const followLatest = useCallback(() => {
    stickRef.current = true
  }, [])

  const openSegment = useCallback(
    (id: string) => {
      if (id && id !== chatId) navigate(`/chats/${id}`)
    },
    [chatId, navigate],
  )

  useEffect(() => {
    onSegmentCreated = openSegment
    return () => {
      onSegmentCreated = null
    }
  }, [openSegment])

  const loadOlder = useCallback(async () => {
    const oldest = segments[0]
    if (!oldest?.prev || loadingOlder) return
    stickRef.current = false
    setLoadingOlder(true)
    try {
      const synced = await computer.sync<typeof ChatSc>(oldest.prev)
      if (!mounted.current) return
      if (!canReadChat(synced, computer.getPublicKey())) {
        toast.error("You don't have access to earlier messages.")
        setSegments((current) =>
          current.map((segment, index) => (index === 0 ? { ...segment, prev: undefined } : segment)),
        )
        return
      }
      const view = segmentView(synced)
      setSegments((current) => {
        if (current.some((segment) => segment.id === view.id)) {
          return current.map((segment, index) =>
            index === 0 ? { ...segment, prev: undefined } : segment,
          )
        }
        return [view, ...current]
      })
    } catch (err) {
      if (!mounted.current) return
      if (isDecryptionFailure(err)) {
        toast.error("You don't have access to earlier messages.")
        setSegments((current) =>
          current.map((segment, index) => (index === 0 ? { ...segment, prev: undefined } : segment)),
        )
        return
      }
      if (err instanceof Error) toast.error(err.message)
    } finally {
      if (mounted.current) setLoadingOlder(false)
    }
  }, [computer, loadingOlder, segments, toast])

  const selfKey = computer.getPublicKey()
  const canPost = Boolean(chatObj && writerKeys(chatObj).includes(selfKey))
  const messages = segments.flatMap((segment) => segment.messages)
  const hasMore = Boolean(segments[0]?.prev)

  if (access === 'private') {
    return (
      <AccessState
        title="Private chat"
        body="You don't have access to this conversation."
        refreshing={refreshing}
        onRefresh={refreshFromHeader}
      />
    )
  }

  if (access === 'invalid') {
    return (
      <AccessState
        title="Not a valid chat"
        alert
        refreshing={refreshing}
        onRefresh={refreshFromHeader}
      />
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-card">
      {access === 'loading' || !chatObj ? (
        <div className="flex flex-1 items-center justify-center bg-muted dark:bg-background">
          <p className="text-sm text-muted-foreground">Loading chat…</p>
        </div>
      ) : (
        <>
          <ChatHeader
            channelName={chatObj.channelName}
            participantCount={readerCount(chatObj)}
            canInvite={canPost}
            refreshing={refreshing}
            refreshChat={refreshFromHeader}
            chatObj={chatObj}
          />
          <MessagePane
            messages={messages}
            selfKey={selfKey}
            stickRef={stickRef}
            hasMore={hasMore}
            loadingMore={loadingOlder}
            onLoadMore={() => void loadOlder()}
          />
          <ChatInput
            chatId={chatId}
            disabled={!canPost}
            refreshChat={refreshChat}
            onWillSend={followLatest}
            onSegment={openSegment}
          />
        </>
      )}
    </div>
  )
}
