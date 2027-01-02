import { ComputerContext, Modal, UtilsContext, useWalletSession } from '@bitcoin-computer/components'
import { useContext, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus } from 'lucide-react'

import { VITE_CHAT_MOD_SPEC } from '../constants/modSpecs'
import { ChatSc } from '../contracts/chat'
import { chatErrorMessage, ensureWallet } from '../lib/chat-error'
import { publishChat } from '../lib/chat-segment'
import {
  isChatSc,
  isDecryptionFailure,
  isListedChat,
  isPrivateChat,
  ownerKeys,
  visibleChats,
} from '../lib/chat-access'
import { ChatVisibilityField, PrivateChatMark, type ChatVisibility } from './ChatPrivacy'
import { Chat } from './Chat'
import {
  channelInitials,
  compareChats,
  formatListTime,
  lastMessage,
  previewText,
  timeDateTime,
} from '../lib/chat-display'
import { SmartContract } from '@bitcoin-computer/lib'
import { ChatAvatar } from './ChatAvatar'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'

const newChatModal = 'new-chat-modal'

// Modal renders content(contentData) as a function, so the list registers a handler the form can call.
let onChatCreated: ((chat: SmartContract<typeof ChatSc>) => void) | null = null
let resetCreateForm: (() => void) | null = null

function CreateNewChat() {
  const computer = useContext(ComputerContext)
  const session = useWalletSession()
  const [name, setName] = useState('')
  const [visibility, setVisibility] = useState<ChatVisibility>('private')
  const [creating, setCreating] = useState(false)
  const { toast, showLoader } = UtilsContext.useUtilsComponents()

  useEffect(() => {
    resetCreateForm = () => {
      setName('')
      setVisibility('private')
    }
    return () => {
      resetCreateForm = null
    }
  }, [])

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    try {
      showLoader(true)
      setCreating(true)
      ensureWallet(session)
      const created = await publishChat(
        computer,
        VITE_CHAT_MOD_SPEC,
        name,
        computer.getPublicKey(),
        visibility === 'private',
      )
      setName('')
      setVisibility('private')
      Modal.hideModal(newChatModal)
      toast.success('You created a new chat')
      onChatCreated?.(created)
    } catch (err) {
      toast.error(chatErrorMessage(err))
    } finally {
      setCreating(false)
      showLoader(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-4 p-4 md:p-5">
      <div className="grid gap-2">
        <Label htmlFor="channel-name">Channel Name</Label>
        <Input
          type="text"
          id="channel-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Channel name"
          required
        />
      </div>
      <ChatVisibilityField value={visibility} onChange={setVisibility} />
      <Button type="submit" disabled={creating || name.trim() === ''}>
        Create
      </Button>
    </form>
  )
}

type MyRouteParams = {
  id?: string
}

function OpenChat({ onOpen }: { onOpen: (revision: string) => Promise<void> }) {
  const [revision, setRevision] = useState('')
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    const rev = revision.trim()
    if (!rev || opening) return
    setOpening(true)
    setError('')
    try {
      await onOpen(rev)
      setRevision('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No chat found for that revision.')
    } finally {
      setOpening(false)
    }
  }

  return (
    <form onSubmit={submit} className="shrink-0 border-b border-border px-3 py-2">
      <div className="flex items-center gap-2">
        <Label htmlFor="open-revision" className="sr-only">
          Public chat revision
        </Label>
        <Input
          id="open-revision"
          value={revision}
          onChange={(e) => setRevision(e.target.value)}
          placeholder="Revision"
          spellCheck={false}
          autoComplete="off"
          className="font-mono"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'open-revision-error' : undefined}
        />
        <Button type="submit" className="shrink-0" disabled={opening || revision.trim() === ''}>
          Open
        </Button>
      </div>
      {error ? (
        <p id="open-revision-error" role="alert" className="pt-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </form>
  )
}

function ConversationRow({
  chat,
  selected,
  selfKey,
  onSelect,
}: {
  chat: SmartContract<typeof ChatSc>
  selected: boolean
  selfKey: string
  onSelect: () => void
}) {
  const name = chat.channelName?.trim() || 'Chat'
  const last = lastMessage(chat.messages)
  const stamp = last ? formatListTime(last.time) : ''

  return (
    <li className="border-b border-border">
      <button
        type="button"
        className={cn(
          'relative flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors',
          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset focus-visible:outline-none',
          selected ? 'bg-primary/10' : 'hover:bg-accent',
        )}
        onClick={onSelect}
        aria-current={selected ? 'true' : undefined}
      >
        <span
          className={cn('absolute inset-y-0 left-0 w-1', selected ? 'bg-primary' : 'bg-transparent')}
          aria-hidden
        />
        <ChatAvatar label={channelInitials(name)} />
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-center gap-2">
            <span className="flex min-w-0 items-center gap-1">
              <span className="truncate text-sm font-semibold text-foreground">{name}</span>
              {isPrivateChat(chat) ? <PrivateChatMark /> : null}
            </span>
            {stamp ? (
              <time
                className={cn(
                  'ml-auto shrink-0 text-xs',
                  selected ? 'text-primary' : 'text-muted-foreground',
                )}
                dateTime={last ? timeDateTime(last.time) : undefined}
              >
                {stamp}
              </time>
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {previewText(chat.messages, selfKey)}
          </span>
        </span>
      </button>
    </li>
  )
}

export function Chats() {
  const computer = useContext(ComputerContext)
  const session = useWalletSession()
  const publicKey = computer.getPublicKey()
  const params = useParams<MyRouteParams>()
  const navigate = useNavigate()
  const chatId = params.id ?? ''
  const [chats, setChats] = useState<SmartContract<typeof ChatSc>[]>([])
  const chatsRef = useRef(chats)
  chatsRef.current = chats

  useEffect(() => {
    onChatCreated = (chat) => {
      setChats((prev) => {
        const index = prev.findIndex((item) => item._id === chat._id)
        if (index === -1) return [chat, ...prev]
        const next = [...prev]
        next[index] = chat
        return next
      })
      navigate(`/chats/${chat._id}`)
    }
    return () => {
      onChatCreated = null
    }
  }, [navigate])

  useEffect(() => {
    let cancelled = false
    const fetchChats = async () => {
      try {
        const result = await computer.getOUTXOs({ mod: VITE_CHAT_MOD_SPEC, publicKey })
        const chatsPromise: Promise<SmartContract<typeof ChatSc>>[] = []
        result.forEach((rev: string) => {
          chatsPromise.push(
            computer.sync<typeof ChatSc>(rev) as Promise<SmartContract<typeof ChatSc>>,
          )
        })

        const results = await Promise.allSettled(chatsPromise)
        if (cancelled) return
        const successfulChats = results
          .filter(
            (result): result is PromiseFulfilledResult<SmartContract<typeof ChatSc>> =>
              result.status === 'fulfilled',
          )
          .map((result) => result.value)
          .filter((chat) => isListedChat(chat, publicKey))

        // getOUTXOs only returns chats this key owns. Keep a public chat opened by revision.
        setChats((prev) => {
          const ids = new Set(successfulChats.map((chat) => chat._id))
          const opened = prev.filter(
            (chat) =>
              Boolean(chat._id) &&
              !ids.has(chat._id) &&
              !isPrivateChat(chat) &&
              !ownerKeys(chat._owners).includes(publicKey),
          )
          return [...successfulChats, ...opened]
        })
      } catch (error) {
        console.error('Chat list load error:', error)
      }
    }
    void fetchChats()
    return () => {
      cancelled = true
    }
  }, [computer, publicKey])

  useEffect(() => {
    let unsubscribe: (() => void) | undefined
    let cancelled = false
    let recheckChain: Promise<void> = Promise.resolve()

    // A stream event that we cannot decrypt has no chat id. Re-sync chats we already
    // show and drop the ones that are no longer readable.
    const forgetUnreadable = async () => {
      const ids = chatsRef.current.map((chat) => chat._id)
      if (ids.length === 0) return
      const unreadable = new Set<string>()
      for (const id of ids) {
        try {
          const latest = await computer.latest(id)
          const synced = (await computer.sync<typeof ChatSc>(latest)) as SmartContract<typeof ChatSc>
          // A public chat stays. Only a private chat this key cannot read is dropped.
          if (isPrivateChat(synced) && !isListedChat(synced, publicKey)) unreadable.add(id)
        } catch (err) {
          if (isDecryptionFailure(err)) unreadable.add(id)
        }
      }
      if (cancelled || unreadable.size === 0) return
      setChats((prev) => prev.filter((chat) => !unreadable.has(chat._id)))
    }

    const subscribeToNewChats = async () => {
      unsubscribe = await computer.streamTXOs(
        { mod: VITE_CHAT_MOD_SPEC },
        async ({ rev }) => {
          try {
            const newChat = (await computer.sync<typeof ChatSc>(rev)) as SmartContract<typeof ChatSc>
            if (cancelled) return
            if (!isListedChat(newChat, publicKey)) {
              // Keep a public chat opened by revision. Do not add every public chat the stream sees.
              if (!isPrivateChat(newChat)) {
                setChats((prev) => {
                  const index = prev.findIndex((chat) => chat._id === newChat._id)
                  if (index === -1) return prev
                  const next = [...prev]
                  next[index] = newChat
                  return next
                })
                return
              }
              setChats((prev) => prev.filter((chat) => chat._id !== newChat._id))
              return
            }
            setChats((prev) => {
              const exists = prev.findIndex((chat) => chat._id === newChat._id)
              if (exists !== -1) {
                const updated = [...prev]
                updated[exists] = newChat
                return updated
              }
              return [...prev, newChat]
            })
          } catch (err) {
            if (cancelled) return
            if (isDecryptionFailure(err)) {
              recheckChain = recheckChain.catch(() => undefined).then(() => forgetUnreadable())
              await recheckChain
              return
            }
            console.error('Chat list update error:', err)
          }
        },
        (error) => console.error('Chat list SSE error:', error),
      )
    }
    void subscribeToNewChats()

    return () => {
      cancelled = true
      if (unsubscribe) unsubscribe()
    }
  }, [computer, publicKey])

  useEffect(() => {
    if (!chatId || !chats.some((chat) => chat.prev)) return
    let cancelled = false

    // A newer segment points at this head. Follow it so the next post does not fork.
    const followHead = async () => {
      let openLatest: string
      try {
        openLatest = await computer.latest(chatId)
      } catch {
        return
      }
      for (const chat of chats) {
        if (!chat.prev || chat._id === chatId) continue
        try {
          const prevLatest = await computer.latest(chat.prev)
          if (!cancelled && prevLatest === openLatest && chat._id) {
            navigate(`/chats/${chat._id}`)
            return
          }
        } catch {
          // An unreadable previous segment stays where it is.
        }
      }
    }
    void followHead()
    return () => {
      cancelled = true
    }
  }, [chatId, chats, computer, navigate])

  const newChat = () => {
    resetCreateForm?.()
    // Open on the next turn so this click is not treated as an outside press.
    window.setTimeout(() => Modal.showModal(newChatModal), 0)
  }

  const openRevision = async (revision: string) => {
    let synced: unknown
    try {
      synced = await computer.sync(revision)
    } catch (err) {
      if (isDecryptionFailure(err)) throw new Error('That chat is private.')
      throw new Error('No chat found for that revision.')
    }
    if (!isChatSc(synced) || !synced._id) throw new Error('That revision is not a chat.')
    if (isPrivateChat(synced)) throw new Error('That chat is private.')
    const opened = synced as SmartContract<typeof ChatSc>
    setChats((prev) => {
      const index = prev.findIndex((chat) => chat._id === opened._id)
      if (index === -1) return [opened, ...prev]
      const next = [...prev]
      next[index] = opened
      return next
    })
    navigate(`/chats/${opened._id}`)
  }

  const ordered = visibleChats([...chats].sort(compareChats))

  return (
    <div className="flex min-h-0 flex-1">
      <aside
        className={cn(
          'h-full min-h-0 w-full flex-col bg-sidebar lg:flex lg:w-[340px] lg:shrink-0 lg:border-r lg:border-border',
          chatId ? 'hidden lg:flex' : 'flex',
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-border px-4">
          <h1 className="text-base font-semibold text-foreground">Chats</h1>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={newChat}
            title="Create new chat"
            aria-label="Create new chat"
          >
            <Plus />
          </Button>
        </div>
        <OpenChat onOpen={openRevision} />
        <div className="chat-scroll relative min-h-0 flex-1">
          <ScrollArea className="absolute inset-0">
            {ordered.length === 0 ? (
              <div className="px-6 py-10 text-center">
                {session && !session.connected ? (
                  <>
                    <p className="text-sm font-semibold text-foreground">Connect the wallet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Your chats are on the connected key. A public chat can still be opened by
                      revision.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-foreground">No chats yet</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Create one, or open a public chat with its revision.
                    </p>
                    <Button type="button" className="mt-4" onClick={newChat}>
                      New chat
                    </Button>
                  </>
                )}
              </div>
            ) : (
              <ul aria-label="Conversations">
                {ordered.map((chat) => (
                  <ConversationRow
                    key={chat._id}
                    chat={chat}
                    selected={chat._id === chatId}
                    selfKey={computer.getPublicKey()}
                    onSelect={() => {
                      if (chat._id !== chatId) navigate(`/chats/${chat._id}`)
                    }}
                  />
                ))}
              </ul>
            )}
          </ScrollArea>
        </div>
      </aside>

      <section
        className={cn(
          'h-full min-h-0 min-w-0 flex-1 flex-col',
          chatId ? 'flex' : 'hidden lg:flex',
        )}
      >
        {chatId ? (
          <Chat key={chatId} chatId={chatId} />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 bg-muted px-6 text-center dark:bg-background">
            <p className="text-base font-semibold text-foreground">Select a chat</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Choose a conversation from the list, or create a new one.
            </p>
          </div>
        )}
      </section>

      <Modal.Component title={'Create a New Chat'} content={CreateNewChat} id={newChatModal} />
    </div>
  )
}
