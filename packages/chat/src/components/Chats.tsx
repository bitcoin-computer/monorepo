import { Auth, ComputerContext, Modal, UtilsContext } from '@bitcoin-computer/components'
import { useContext, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus } from 'lucide-react'

import { VITE_CHAT_MOD_SPEC } from '../constants/modSpecs'
import { ChatSc } from '../contracts/chat'
import { Chat } from './Chat'
import { SmartContract } from '@bitcoin-computer/lib'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'

const newChatModal = 'new-chat-modal'

function CreateNewChat() {
  const computer = useContext(ComputerContext)
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const { toast, showLoader } = UtilsContext.useUtilsComponents()
  const navigate = useNavigate()

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    try {
      showLoader(true)
      setCreating(true)
      const { tx, effect } = await computer.encode({
        exp: `new ChatSc("${name}", "${computer.getPublicKey()}")`,
        mod: VITE_CHAT_MOD_SPEC,
      })
      await computer.broadcast(tx)
      setName('')
      if (typeof effect.res === 'object' && !Array.isArray(effect.res)) {
        showLoader(false)
        toast.success('You created a new chat')
        navigate(`/chats/${(effect.res as SmartContract<typeof ChatSc>)._id}`)
        window.location.reload()
      }
    } catch (err) {
      if (err instanceof Error) {
        toast.error(err.message)
      }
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
          placeholder="Channel Name"
          required
        />
      </div>
      <Button type="submit" disabled={creating}>
        Create
      </Button>
    </form>
  )
}

type MyRouteParams = {
  id?: string
}

export function Chats() {
  const computer = useContext(ComputerContext)
  const publicKey = Auth.getComputer().getPublicKey()
  const params = useParams<MyRouteParams>()
  const navigate = useNavigate()
  const [chatId] = useState(params.id || '')
  const [chats, setChats] = useState<ChatSc[]>([])

  useEffect(() => {
    const fetch = async () => {
      const result = await computer.getOUTXOs({ mod: VITE_CHAT_MOD_SPEC, publicKey })
      const chatsPromise: Promise<SmartContract<typeof ChatSc>>[] = []
      result.forEach((rev: string) => {
        chatsPromise.push(
          computer.sync<typeof ChatSc>(rev) as Promise<SmartContract<typeof ChatSc>>,
        )
      })

      Promise.allSettled(chatsPromise).then((results) => {
        const successfulChats = results
          .filter(
            (result): result is PromiseFulfilledResult<SmartContract<typeof ChatSc>> =>
              result.status === 'fulfilled',
          )
          .map((result) => result.value)

        setChats(successfulChats)
      })
    }
    fetch()
  }, [computer, location, navigate])

  useEffect(() => {
    let unsubscribe: () => void
    const subscribeToNewChats = async () => {
      // Stream all new chats with same mod for now
      unsubscribe = await computer.streamTXOs(
        { mod: VITE_CHAT_MOD_SPEC },
        async ({ rev }) => {
          const newChat = (await computer.sync<typeof ChatSc>(rev)) as SmartContract<typeof ChatSc>
          // Filter by ownership
          if (newChat._owners.includes(publicKey)) {
            setChats((prev) => {
              // We receive notifications for any updates of mod
              // We need to check if is this a creation or an update of an existing chat
              const exists = prev.findIndex((chat) => chat._id === newChat._id)
              if (exists !== -1) {
                // Update existing chat with latest data
                const updated = [...prev]
                updated[exists] = newChat
                return updated
              } else {
                // Append if truly new
                return [...prev, newChat]
              }
            })
          }
        },
        (error) => console.error('Chat list SSE error:', error),
      )
    }
    subscribeToNewChats()

    return () => {
      if (unsubscribe) unsubscribe()
    }
  }, [computer, publicKey])

  const newChat = () => {
    // The shared dialog stays mounted, so Radix treats the trusted click that
    // opens it as an outside press and closes it on the same turn.
    window.setTimeout(() => Modal.showModal(newChatModal), 0)
  }

  return (
    <>
      <div className="grid h-[calc(100vh-10vh)] w-full grid-cols-1 grid-rows-2 gap-4 lg:grid-cols-3 lg:grid-rows-1">
        <Card className="h-full min-h-0 gap-0 overflow-hidden py-0">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 className="text-sm font-bold tracking-wide text-foreground uppercase">My Chats</h2>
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
          <ScrollArea className="min-h-0 flex-1">
            <ul>
              {chats.map((chat) => {
                const selected = chat._id === chatId
                return (
                  <li key={chat._id}>
                    <button
                      type="button"
                      className={`flex w-full items-center px-4 py-3 text-left text-sm text-foreground hover:bg-muted ${selected ? 'bg-muted font-bold' : ''}`}
                      onClick={() => {
                        navigate(`/chats/${chat._id}`)
                        window.location.reload()
                      }}
                    >
                      {chat.channelName}
                    </button>
                  </li>
                )
              })}
            </ul>
          </ScrollArea>
        </Card>
        <div className="min-h-0 lg:col-span-2">
          {chatId ? (
            <Chat chatId={chatId}></Chat>
          ) : (
            <Card className="flex h-full items-center justify-center p-6">
              <p className="text-center text-lg text-muted-foreground md:text-xl">
                Create new chat or select a existing existing one{' '}
              </p>
            </Card>
          )}
        </div>
      </div>
      <Modal.Component title={'Create a New Chat'} content={CreateNewChat} id={newChatModal} />
    </>
  )
}
