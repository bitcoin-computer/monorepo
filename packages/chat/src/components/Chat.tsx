import { ComputerContext, Modal, sleep, UtilsContext } from '@bitcoin-computer/components'
import { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { RefreshCw, UserPlus } from 'lucide-react'

import { ChatSc } from '../contracts/chat'
import { SmartContract } from '@bitcoin-computer/lib'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'

const addUserModal = 'add-user-modal'

interface messageI {
  text: string
  publicKey: string
  time: string
}
const getInitials = (name: string | undefined) => {
  if (!name) {
    return ''
  }
  const names = name.trim().split(' ')
  if (names.length === 1) return names[0].charAt(0).toUpperCase()
  return (names[0].charAt(0) + names[1].charAt(0)).toUpperCase()
}

const getColor = (publicKey: string) => {
  return `#${publicKey.slice(0, 6)}`
}

const getInitialsFromPublicKey = (publicKey: string) => {
  return (publicKey[0].charAt(0) + publicKey[3].charAt(0)).toUpperCase()
}

const formatTime = (str: string) => {
  const date = new Date(parseInt(str))
  const hours = date.getHours()
  const minutes = date.getMinutes()

  // Format time
  const formattedTime = `${hours < 10 ? '0' + hours : hours}:${minutes < 10 ? '0' + minutes : minutes}`

  // Format date as dd mmm yy
  const day = date.getDate()
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ]
  const month = monthNames[date.getMonth()]
  const year = date.getFullYear().toString().slice(-2)

  const formattedDate = `${day < 10 ? '0' + day : day} ${month}'${year}`

  return `${formattedDate} ${formattedTime}`
}

const Avatar = ({ publicKey }: { publicKey: string }) => {
  return (
    <div
      className="flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
      style={{ backgroundColor: getColor(publicKey) }}
    >
      {getInitialsFromPublicKey(publicKey)}
    </div>
  )
}

const ReceivedMessage = ({ message }: { message: messageI }) => {
  return (
    <div className="mb-2 flex items-start gap-2">
      <Avatar publicKey={message.publicKey} />
      <div className="flex w-full max-w-[320px] flex-col rounded-lg bg-muted p-2 leading-normal">
        <p className="py-1 text-sm text-foreground">{message.text}</p>
        <span className="text-xs text-muted-foreground">{formatTime(message.time)}</span>
      </div>
    </div>
  )
}

const SentMessage = ({ message }: { message: messageI }) => {
  return (
    <div className="mb-2 flex items-start justify-end gap-2">
      <div className="flex w-full max-w-[320px] flex-col items-end rounded-lg bg-primary/15 p-2 leading-normal">
        <p className="py-1 text-sm text-foreground">{message.text}</p>
        <span className="text-xs text-muted-foreground">{formatTime(message.time)}</span>
      </div>
      <Avatar publicKey={message.publicKey} />
    </div>
  )
}

function AddUserToChat(chatObj: SmartContract<typeof ChatSc>) {
  const [publicKey, setPublicKey] = useState('')
  const [creating, setCreating] = useState(false)
  const { toast } = UtilsContext.useUtilsComponents()

  const inviteUser = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    try {
      setCreating(true)
      await chatObj.invite(publicKey)
      setPublicKey('')
      toast.success('User added to the chat')
      Modal.hideModal(addUserModal)
    } catch (err) {
      if (err instanceof Error) {
        toast.error(err.message)
      }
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
          value={publicKey}
          onChange={(e) => setPublicKey(e.target.value)}
          placeholder="User Public Key"
          required
        />
      </div>
      <Button type="submit" disabled={creating}>
        Invite
      </Button>
    </form>
  )
}

const ChatHeader = ({
  channelName,
  refreshChat,
  chatObj,
}: {
  channelName?: string
  refreshChat: () => Promise<void>
  chatObj: SmartContract<typeof ChatSc>
}) => {
  const [addUserToChat, setAddUserToChat] = useState<SmartContract<typeof ChatSc>>()

  const addUser = (chat: SmartContract<typeof ChatSc>) => {
    setAddUserToChat(chat)
    // The shared dialog stays mounted, so Radix treats the trusted click that
    // opens it as an outside press and closes it on the same turn.
    window.setTimeout(() => Modal.showModal(addUserModal), 0)
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 items-center">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-lg font-semibold text-primary-foreground">
            {getInitials(channelName)}
          </div>
          <div className="ml-3 min-w-0">
            <h5 className="truncate text-lg font-semibold text-foreground">{channelName}</h5>
            <Badge variant="secondary">Online</Badge>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            onClick={refreshChat}
            aria-label="Refresh chat"
          >
            <RefreshCw />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            onClick={() => addUser(chatObj)}
            aria-label="Add user"
          >
            <UserPlus />
          </Button>
        </div>
      </div>
      <Separator />
      <Modal.Component
        title={'Add new user to chat'}
        content={AddUserToChat}
        id={addUserModal}
        contentData={addUserToChat}
      />
    </div>
  )
}

const ChatInput = ({
  disabled,
  refreshChat,
  chatId,
}: {
  chatId: string
  disabled: boolean
  refreshChat: () => Promise<void>
}) => {
  const computer = useContext(ComputerContext)
  const [message, setMessage] = useState<string>('')
  const [sending, setSending] = useState(false)
  const { toast, showLoader } = UtilsContext.useUtilsComponents()

  const sendMessage = async () => {
    try {
      setSending(true)
      showLoader(true)
      const messageData: messageI = {
        text: message,
        publicKey: computer.getPublicKey(),
        time: Date.now().toString(),
      }
      const latesRev = await computer.latest(chatId)
      const chatObj = await computer.sync<typeof ChatSc>(latesRev)
      await chatObj.post(JSON.stringify(messageData))
      await sleep(2000)
      await refreshChat()
      setMessage('')
    } catch (error) {
      if (error instanceof Error) toast.error(error.message)
    } finally {
      showLoader(false)
      setSending(false)
    }
  }

  return (
    <form
      className="flex items-center gap-2 border-t border-border p-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (sending || disabled) return
        sendMessage()
      }}
    >
      <Input
        type="text"
        className="flex-1"
        placeholder={disabled ? "You don't have access" : 'Type your message...'}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        disabled={disabled}
        aria-label="Message"
      />
      <Button type="submit" disabled={sending || disabled}>
        Send
      </Button>
    </form>
  )
}

export function Chat({ chatId }: { chatId: string }) {
  const computer = useContext(ComputerContext)
  const { showLoader } = UtilsContext.useUtilsComponents()
  const navigate = useNavigate()
  const [id] = useState(chatId || '')
  const [chatObj, setChatObj] = useState<SmartContract<typeof ChatSc> | null>(null)
  const [messages, setMessages] = useState<messageI[]>([])
  const [loadError, setLoadError] = useState<string | null>(null)

  const refreshChat = async () => {
    try {
      showLoader(true)
      setLoadError(null)
      const latesRev = await computer.latest(id)
      const synced = await computer.sync<typeof ChatSc>(latesRev)
      setChatObj(synced)
      const messagesData: messageI[] = []
      synced.messages.forEach((message) => {
        messagesData.push(JSON.parse(message))
      })
      setMessages(messagesData)
    } catch {
      setLoadError('Not a valid chat')
    } finally {
      showLoader(false)
    }
  }

  useEffect(() => {
    const fetch = async () => {
      await refreshChat()
    }
    fetch()
  }, [computer, id, chatId, location, navigate])

  useEffect(() => {
    let unsubscribe: () => void
    const subscribeToChatUpdates = async () => {
      if (!id) return
      unsubscribe = await computer.subscribe(
        id, // Subscribe to this chat's ID (gets updates to its lineage)
        // eslint-disable-next-line no-empty-pattern
        async ({}) => {
          // If new post, refresh the chat for now
          await refreshChat()
        },
        (error) => console.error('Chat SSE error:', error),
      )
    }
    subscribeToChatUpdates()

    return () => {
      if (unsubscribe) unsubscribe()
    }
  }, [id, computer])

  return (
    <Card className="h-full min-h-0 gap-0 overflow-hidden py-0">
      {loadError && !chatObj ? (
        <div className="p-4">
          <p className="text-sm text-destructive" role="alert">
            {loadError}
          </p>
        </div>
      ) : null}
      {chatObj && (
        <div className="flex h-full min-h-0 flex-col">
          <ChatHeader channelName={chatObj.channelName} refreshChat={refreshChat} chatObj={chatObj} />

          <ScrollArea className="min-h-0 flex-1">
            <div className="p-4">
              {messages.map((data, index) =>
                data.publicKey === computer.getPublicKey() ? (
                  <SentMessage message={data} key={`${chatObj?._id}_${index.toString()}`} />
                ) : (
                  <ReceivedMessage message={data} key={`${chatObj?._id}_${index.toString()}`} />
                ),
              )}
            </div>
          </ScrollArea>

          <ChatInput
            chatId={id}
            disabled={!chatObj?._owners.includes(computer.getPublicKey())}
            refreshChat={refreshChat}
          />
        </div>
      )}
    </Card>
  )
}
