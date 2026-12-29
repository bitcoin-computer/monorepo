import { ComputerContext, FieldError, Modal, UtilsContext } from '@bitcoin-computer/components'
import {
  ChessChallengeTxWrapperHelper,
  ChessContractHelper,
} from '@bitcoin-computer/chess-contracts'
import { useContext, useState } from 'react'
import {
  VITE_CHESS_CHALLENGE_MOD_SPEC,
  VITE_CHESS_GAME_MOD_SPEC,
  VITE_CHESS_USER_MOD_SPEC,
  VITE_TBC20_MOD_SPEC,
} from '../constants/modSpecs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { notifyGamesUpdated } from './utils/gamesRefresh'

export const newGameModal = 'new-game-modal'

function NewGameModalContent({
  nameW,
  publicKeyB,
  setSecondPlayerPublicKey,
  wagerAmount,
  setWagerAmount,
  handleClear,
}: {
  nameW: string
  publicKeyB: string
  setSecondPlayerPublicKey: React.Dispatch<React.SetStateAction<string>>
  wagerAmount: string
  setWagerAmount: React.Dispatch<React.SetStateAction<string>>
  handleClear: () => void
}) {
  const computer = useContext(ComputerContext)
  const { showLoader, toast } = UtilsContext.useUtilsComponents()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    if (submitting) return
    setFormError(null)
    try {
      setSubmitting(true)
      showLoader(true)

      const wager = BigInt(wagerAmount)
      if (wager <= 0n) {
        setFormError('Wager amount must be positive')
        return
      }
      if (!publicKeyB) {
        setFormError('Opponent public key is required')
        return
      }

      const helper = ChessContractHelper.fromModSpecs(
        computer,
        VITE_CHESS_GAME_MOD_SPEC,
        VITE_CHESS_USER_MOD_SPEC,
        VITE_TBC20_MOD_SPEC,
      )

      // Find a token with enough balance to wager
      const token = await helper.findAnyToken(wager)
      if (!token) {
        throw new Error(
          `No token with sufficient balance found. You need at least ${wagerAmount} tokens.`,
        )
      }

      // Create the chess game on-chain
      const chess = await helper.createGame(token._root, wager)

      // White deposits their wager atomically with the game creation step
      await helper.depositTokens(chess._rev, token._rev, wager, nameW, publicKeyB)
      await helper.addGameToUserIfNeeded(chess._id)

      // Create a challenge so Black can find and accept the game
      const chessChallengeTxWrapperHelper = new ChessChallengeTxWrapperHelper({
        computer,
        mod: VITE_CHESS_CHALLENGE_MOD_SPEC,
      })
      await chessChallengeTxWrapperHelper.createChessChallengeTxWrapper(
        chess._rev,
        wager,
        token._root,
        computer.getPublicKey(),
        publicKeyB,
      )

      toast.success('Challenge sent! Waiting for opponent to accept.')
      notifyGamesUpdated()
      Modal.hideModal(newGameModal)
      handleClear()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Error occurred!')
    } finally {
      setSubmitting(false)
      showLoader(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="w-full">
      <div className="grid gap-6 border-b border-border p-6">
        <div className="grid gap-2">
          <Label htmlFor="wagerAmount">Wager Amount (tokens)</Label>
          <Input
            type="number"
            id="wagerAmount"
            min="1"
            step="1"
            value={wagerAmount}
            onChange={(e) => {
              setWagerAmount(e.target.value)
              if (formError) setFormError(null)
            }}
          />
          <p className="text-xs text-muted-foreground">
            Each player wagers this many tokens. Winner takes the full pot.
          </p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="publicKeyB">Opponent Public Key</Label>
          <Input
            type="text"
            id="publicKeyB"
            value={publicKeyB}
            onChange={(e) => {
              setSecondPlayerPublicKey(e.target.value)
              if (formError) setFormError(null)
            }}
            placeholder="Paste opponent's public key"
          />
          <FieldError>{formError}</FieldError>
        </div>
      </div>
      <div className="p-6">
        <Button type="submit" disabled={submitting}>
          Create Game
        </Button>
      </div>
    </form>
  )
}

export function NewGameModal() {
  const [nameW, setNameW] = useState('White')
  const [publicKeyB, setSecondPlayerPublicKey] = useState('')
  const [wagerAmount, setWagerAmount] = useState('5')

  const handleClear = () => {
    setNameW('White')
    setSecondPlayerPublicKey('')
    setWagerAmount('5')
  }

  return (
    <Modal.Component
      title={'New Game'}
      content={NewGameModalContent}
      contentData={{
        nameW,
        setNameW,
        publicKeyB,
        setSecondPlayerPublicKey,
        wagerAmount,
        setWagerAmount,
        handleClear,
      }}
      id={newGameModal}
      onClickClose={handleClear}
    />
  )
}
