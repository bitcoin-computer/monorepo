import { useContext, useEffect, useState } from 'react'
import {
  bigIntToStr,
  ComputerContext,
  FieldError,
  Modal,
  UtilsContext,
} from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { User, UserHelper } from '@bitcoin-computer/chess-contracts'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { VITE_CHESS_USER_MOD_SPEC } from '../constants/modSpecs'

export const creaetUserModal = 'create-user-modal'

export function CreateUserModalContent({
  userTxId,
  setUserTxId,
  computer,
  setUserName,
  userName,
  setUser,
  setTitle,
  currentBalance,
}: {
  userTxId: string
  setUserTxId: React.Dispatch<React.SetStateAction<string>>
  computer: Computer
  userName: string
  setUserName: React.Dispatch<React.SetStateAction<string>>
  setUser: React.Dispatch<React.SetStateAction<User | null>>
  setTitle: React.Dispatch<React.SetStateAction<string>>
  currentBalance: bigint
}) {
  const { showLoader } = UtilsContext.useUtilsComponents()
  const [balance, setBalance] = useState<bigint>(currentBalance)
  const [address, setAddress] = useState<string>('')
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    if (submitting) return
    setFormError(null)
    if (!userName.trim()) {
      setFormError('Enter a name')
      return
    }
    try {
      setSubmitting(true)
      showLoader(true)
      const userHelper = new UserHelper({ computer, mod: VITE_CHESS_USER_MOD_SPEC })
      const txId = await userHelper.createUser(userName)
      const rev = await computer.latest(txId + ':0')
      const user = await computer.sync<typeof User>(rev)
      setUser(user)
      setUserTxId(txId)
      setTitle('Account created!')
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error occurred!')
    } finally {
      setSubmitting(false)
      showLoader(false)
    }
  }

  const fund = async () => {
    await computer.faucet(1e8)
    setBalance((await computer.getBalance()).balance)
  }

  const refreshBalance = async () => {
    setBalance((await computer.getBalance()).balance)
    setAddress(await computer.getAddress())
  }

  useEffect(() => {
    refreshBalance()
  }, [])

  return (
    <div className="mx-auto max-w-md p-6">
      {userTxId ? (
        <div className="flex flex-col items-start">
          <span className="text-foreground">Click on &quot;New Game&quot; to start playing.</span>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="rounded-lg bg-muted py-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-muted-foreground">
                  Balance: {bigIntToStr(balance)} {computer.getChain()}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Refresh balance"
                  onClick={() => {
                    void refreshBalance()
                  }}
                >
                  <RefreshCw />
                </Button>
              </div>
              {computer.getNetwork() === 'regtest' && (
                <Button id="fund-wallet" type="button" variant="outline" onClick={fund}>
                  Fund Wallet
                </Button>
              )}
            </div>
            {computer.getNetwork() !== 'regtest' && (
              <div className="mt-4">
                <p className="mb-2 text-sm font-medium text-muted-foreground">Fund your address</p>
                <p className="text-sm break-all text-foreground">{address}</p>
              </div>
            )}
          </div>

          <form onSubmit={onSubmit} className="space-y-6">
            <div className="grid gap-2">
              <Label htmlFor="userName">Name</Label>
              <Input
                type="text"
                id="userName"
                value={userName}
                onChange={(e) => {
                  setUserName(e.target.value)
                  if (formError) setFormError(null)
                }}
                placeholder="Enter your name"
              />
              <FieldError>{formError}</FieldError>
            </div>
            <Button type="submit" className="w-full" disabled={balance === 0n || submitting}>
              Create Account
            </Button>
          </form>
        </div>
      )}
    </div>
  )
}

export function CreateUserModal({
  setUser,
  currentBalance,
}: {
  setUser: React.Dispatch<React.SetStateAction<User | null>>
  currentBalance: bigint
}) {
  const computer = useContext(ComputerContext)
  const [userTxId, setUserTxId] = useState('')
  const [userName, setUserName] = useState('')
  const [title, setTitle] = useState<string>('Please create your account!')

  return (
    <Modal.Component
      title={title}
      content={CreateUserModalContent}
      contentData={{
        computer,
        userTxId,
        setUserTxId,
        userName,
        setUserName,
        setUser,
        setTitle,
        currentBalance,
      }}
      id={creaetUserModal}
    />
  )
}
