import { useContext, useState } from 'react'
import { ComputerContext, Modal } from '@bitcoin-computer/components'
import { Link } from 'react-router-dom'
import { VITE_CHAT_MOD_SPEC } from '../constants/modSpecs'
import { SmartContract } from '@bitcoin-computer/lib'
import { ChatSc, createChatExpression } from '../contracts/chat'
import { ChatVisibilityField, type ChatVisibility } from './ChatPrivacy'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function SuccessContent(rev: string) {
  return (
    <>
      <div className="p-4 md:p-5">
        <p>
          You created a{' '}
          <Link
            to={`/chats/${rev}`}
            className="font-medium text-primary hover:underline"
            onClick={() => {
              Modal.hideModal('success-modal')
            }}
          >
            chat
          </Link>
        </p>
      </div>
      <div className="flex items-center border-t border-border p-4 md:p-5">
        <Button type="button" onClick={() => Modal.hideModal('success-modal')}>
          Close
        </Button>
      </div>
    </>
  )
}

function ErrorContent(msg: string) {
  return (
    <>
      <div className="p-4 md:p-5">
        <p>
          Something went wrong.
          <br />
          <br />
          {msg}
        </p>
      </div>
      <div className="flex items-center border-t border-border p-4 md:p-5">
        <Button
          type="button"
          onClick={() => {
            Modal.hideModal('error-modal')
          }}
        >
          Close
        </Button>
      </div>
    </>
  )
}

export default function Mint() {
  const computer = useContext(ComputerContext)
  const [successRev, setSuccessRev] = useState('')
  const [errorMsg, setErrorMsg] = useState('')
  const [name, setName] = useState('')
  const [visibility, setVisibility] = useState<ChatVisibility>('private')

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    try {
      const { tx, effect } = await computer.encode({
        exp: createChatExpression(name, computer.getPublicKey(), visibility === 'private'),
        mod: VITE_CHAT_MOD_SPEC,
      })
      await computer.broadcast(tx)
      if (typeof effect.res === 'object' && !Array.isArray(effect.res)) {
        setSuccessRev((effect.res as SmartContract<typeof ChatSc>)._id as string)
        Modal.showModal('success-modal')
      } else {
        setErrorMsg('Error occurred while creating chat')
        Modal.showModal('error-modal')
      }
    } catch (err) {
      if (err instanceof Error) {
        setErrorMsg(err.message)
        Modal.showModal('error-modal')
      }
    }
  }

  return (
    <>
      <form onSubmit={onSubmit} className="grid max-w-sm gap-4 py-4">
        <h2 className="text-2xl font-bold text-foreground">Create a new Chat</h2>
        <div className="grid gap-2">
          <Label htmlFor="name">Channel Name</Label>
          <Input
            type="text"
            id="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <ChatVisibilityField value={visibility} onChange={setVisibility} name="mint-visibility" />
        <Button type="submit" className="w-fit">
          New Chat
        </Button>
      </form>
      <Modal.Component
        title={'Success'}
        content={SuccessContent}
        contentData={successRev}
        id={'success-modal'}
      />
      <Modal.Component
        title={'Error'}
        content={ErrorContent}
        contentData={errorMsg}
        id={'error-modal'}
      />
    </>
  )
}
