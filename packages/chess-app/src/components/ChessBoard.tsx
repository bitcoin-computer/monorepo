import {
  Auth,
  ComputerContext,
  bigIntToStr,
  Modal,
  UtilsContext,
} from '@bitcoin-computer/components'
import {
  ChessContract,
  ChessContractHelper,
  Chess as ChessLib,
  getPayoutRev,
  Square,
  User,
} from '@bitcoin-computer/chess-contracts'
import { useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Chessboard } from 'react-chessboard'
import {
  VITE_CHESS_GAME_MOD_SPEC,
  VITE_CHESS_USER_MOD_SPEC,
  VITE_TBC20_MOD_SPEC,
} from '../constants/modSpecs'
import { signInModal } from './Navbar'
import { getGameState, isCreatorRefunded } from './utils'
import { notifyGamesUpdated } from './utils/gamesRefresh'
import { NewGameModal, newGameModal } from './NewGame'
import { Piece } from 'react-chessboard/dist/chessboard/types'
import { CreateUserModal, creaetUserModal } from './CreateUser'
import { ChallengeListWrapper } from './ChallengesListWrapper'
import { Computer, SmartContract } from '@bitcoin-computer/lib'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { ActiveTurnsList, GameListsProvider, MyGamesList } from './GamesListWrapper'

const winnerModal = 'winner-modal'

function currentPlayer(fen: string) {
  const parts = fen.split(' ')
  const activeColor = parts[1]
  if (activeColor === 'w') return 'White'
  if (activeColor === 'b') return 'Black'
  throw new Error('Invalid FEN: Unknown active color')
}

/** Returns the winner's public key when the game is over, or null if still in progress. */
function getWinnerPubKey(chessContract: SmartContract<typeof ChessContract>): string | null {
  const chessLibrary = new ChessLib(chessContract.fen)
  const { publicKeyW, publicKeyB } = chessContract
  if (chessLibrary.isCheckmate()) return chessLibrary.turn() === 'b' ? publicKeyW : publicKeyB
  // Draw or resign: check if withdraws have been set
  if (chessLibrary.isGameOver()) {
    // After a draw, current owner is whoever made the last move — not a traditional "winner"
    return chessContract._owners[0] || null
  }
  // resign: withdraws set but fen-game not over — winner determined by withdraws
  if (chessContract.withdraws.length > 0) {
    // Figure out who has the withdraw entry
    const winnerTokenId = chessContract.withdraws[0][1]
    if (winnerTokenId === chessContract.tokenIdW) return publicKeyW
    if (winnerTokenId === chessContract.tokenIdB) return publicKeyB
  }
  return null
}

/** Returns true when the game is functionally over (checkmate, draw, or resign). */
function isGameOver(
  chessContract: SmartContract<typeof ChessContract>,
  creatorRefunded = false,
): boolean {
  if (creatorRefunded) return false
  if (!isFullyFunded(chessContract)) return false
  return new ChessLib(chessContract.fen).isGameOver() || chessContract.withdraws.length > 0
}

function isFullyFunded(chessContract: SmartContract<typeof ChessContract>): boolean {
  return !!chessContract.publicKeyW && !!chessContract.publicKeyB
}

function CanceledChallengePanel() {
  return (
    <Card className="w-full border border-[var(--bc-warning-500)]">
      <CardContent className="p-8 text-center">
        <h2 className="mb-3 text-xl font-bold">Challenge canceled</h2>
        <p className="text-sm text-muted-foreground">
          This game was canceled before it started. The creator&apos;s wager has been refunded.
        </p>
      </CardContent>
    </Card>
  )
}

function WaitingForOpponent({
  chessContract,
  helper,
  onCancel,
  isCancelling,
}: {
  chessContract: SmartContract<typeof ChessContract>
  helper: ChessContractHelper
  onCancel: () => Promise<void>
  isCancelling: boolean
}) {
  // The invited opponent can cancel too; the creator then only claims the refund.
  const hasPendingRefund = helper.hasPendingRefund(chessContract)
  const canCancel =
    (helper.canCancel(chessContract) || hasPendingRefund) && helper.isCreator(chessContract)
  const isInvitedBlack = helper.computer.getPublicKey() === chessContract.publicKeyB

  return (
    <Card className="w-full">
      <CardContent className="p-8 text-center">
        <h2 className="mb-3 text-xl font-bold">Game not started yet</h2>
        {isInvitedBlack ? (
          <p className="mb-4 text-sm text-muted-foreground">
            Accept the challenge from the <strong>Challenges</strong> list and deposit your wager to
            start the game.
          </p>
        ) : (
          <p className="mb-4 text-sm text-muted-foreground">
            Waiting for your opponent to accept the challenge and deposit their wager.
          </p>
        )}
        <dl className="mx-auto max-w-md space-y-2 text-left text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-muted-foreground">Wager</dt>
            <dd className="font-semibold">{chessContract.wagerAmount.toString()} tokens each</dd>
          </div>
          {chessContract.nameW && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">White</dt>
              <dd className="font-semibold">{chessContract.nameW}</dd>
            </div>
          )}
          {chessContract.publicKeyB && (
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Black</dt>
              <dd
                className="max-w-[200px] truncate font-mono text-xs"
                title={chessContract.publicKeyB}
              >
                {chessContract.publicKeyB}
              </dd>
            </div>
          )}
        </dl>
        {canCancel && (
          <Button
            type="button"
            variant="destructive"
            className="mt-6"
            onClick={() => onCancel()}
            disabled={isCancelling}
          >
            {isCancelling
              ? 'Cancelling…'
              : hasPendingRefund
                ? 'Claim Refunded Wager'
                : 'Cancel Challenge & Refund Wager'}
          </Button>
        )}
        <p className="mt-6 text-xs text-muted-foreground">
          The board will appear automatically once both players have deposited.
        </p>
      </CardContent>
    </Card>
  )
}

function ListLayout(props: { listOfMoves: string[] }) {
  const { listOfMoves } = props
  const rows = []
  for (let i = 0; i < listOfMoves.length; i += 2) {
    const item1 = listOfMoves[i]
    const item2 = listOfMoves[i + 1]
    if (item1 && item2) {
      rows.push(
        <div key={i} className="flex space-x-4 font-semibold text-foreground">
          <div className="w-4">{i / 2 + 1}.</div>
          <div className="w-1/2">{item1}</div>
          <div className="w-1/2">{item2}</div>
        </div>,
      )
    } else if (item1) {
      rows.push(
        <div key={i} className="flex space-x-4 font-semibold text-foreground">
          <div className="w-4">{i / 2 + 1}.</div>
          <div className="w-full">{item1}</div>
        </div>,
      )
    }
  }
  return <div className="space-y-2">{rows}</div>
}

function WinnerModal(data: {
  winnerPubKey: string
  userPubKey: string
  wagerAmount: string
  isDraw: boolean
}) {
  const isWinner = data.winnerPubKey === data.userPubKey
  return (
    <>
      <div className="p-4">
        {data.isDraw ? (
          <div className="text-center">
            <h2 className="mb-2 text-2xl font-bold text-primary">Draw!</h2>
            <p className="text-sm text-muted-foreground">
              Each player can withdraw their {data.wagerAmount} tokens back.
            </p>
          </div>
        ) : isWinner ? (
          <div className="text-center">
            <h2 className="mb-4 text-3xl font-bold text-[var(--bc-warning-500)]">
              Congratulations!
            </h2>
            <p className="mb-2 text-lg font-medium text-foreground">You won the game!</p>
            <p className="text-2xl font-semibold text-[var(--bc-success-500)]">
              Prize: {data.wagerAmount} tokens
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Click &quot;Withdraw Tokens&quot; on the board to collect your prize. Withdrawal waits
              until the final game transaction is confirmed on-chain.
            </p>
          </div>
        ) : (
          <div className="text-center">
            <h2 className="mb-2 text-2xl font-semibold text-foreground">Sorry, you lost.</h2>
            <p className="text-sm text-muted-foreground">Better luck next time!</p>
          </div>
        )}
      </div>
      <div className="flex items-center border-t border-border p-6">
        <Button type="button" onClick={() => Modal.hideModal(winnerModal)}>
          Close
        </Button>
      </div>
    </>
  )
}

function ActionButtons({
  chessContract,
  computer,
  hasWithdrawn,
  onWithdraw,
  onResign,
}: {
  chessContract: SmartContract<typeof ChessContract>
  computer: Computer
  hasWithdrawn: boolean
  onWithdraw: () => Promise<void>
  onResign: () => Promise<void>
}) {
  const myPubKey = computer.getPublicKey()
  const gameOver = isGameOver(chessContract)
  const isMyTurn = chessContract._owners[0] === myPubKey
  const fullyFunded = !!chessContract.publicKeyW && !!chessContract.publicKeyB

  // Determine my token ID (based on which side I'm playing)
  const myTokenId =
    myPubKey === chessContract.publicKeyW ? chessContract.tokenIdW : chessContract.tokenIdB

  // Does the chess contract declare a payout for my token id?
  const isPayoutEligible =
    chessContract.withdraws.length > 0 && chessContract.withdraws.some(([, id]) => id === myTokenId)

  if (!fullyFunded) return null

  return (
    <div className="flex flex-col gap-2">
      {/* Resign: only for current player during an active game */}
      {!gameOver && isMyTurn && (
        <Button type="button" variant="destructive" className="w-full" onClick={onResign}>
          Resign
        </Button>
      )}

      {/* Withdraw Tokens: shown when the chess contract declares a payout for my
          token and it has not been claimed yet. The helper waits for the game
          tip to confirm before TBC777 withdraw (InnerComputer history must be
          confirmed). */}
      {isPayoutEligible && !hasWithdrawn && (
        <Button type="button" className="w-full" onClick={onWithdraw}>
          Withdraw Tokens
        </Button>
      )}

      {isPayoutEligible && hasWithdrawn && (
        <p className="mt-1 text-sm font-medium text-[var(--bc-success-500)]">
          Tokens withdrawn to your wallet.
        </p>
      )}
    </div>
  )
}

export function ChessBoard() {
  const params = useParams()
  const navigate = useNavigate()
  const { toast, showLoader } = UtilsContext.useUtilsComponents()
  const [gameId, setGameId] = useState<string>(params.id || '')
  const [orientation, setOrientation] = useState<'white' | 'black'>('white')
  const [winnerData, setWinnerData] = useState<{
    winnerPubKey: string
    userPubKey: string
    wagerAmount: string
    isDraw: boolean
  } | null>(null)
  const [game, setGame] = useState<ChessLib | null>(null)
  const [chessContract, setChessContract] = useState<SmartContract<typeof ChessContract> | null>(
    null,
  )
  const [chessContractId, setChessContractId] = useState<string>('')
  const [user, setUser] = useState<User | null>(null)
  const [balance, setBalance] = useState<bigint>(0n)
  const [hasWithdrawn, setHasWithdrawn] = useState<boolean>(false)
  const [isCancelling, setIsCancelling] = useState<boolean>(false)
  const [creatorRefunded, setCreatorRefunded] = useState<boolean>(false)

  const computer = useContext(ComputerContext)

  // Tracks which gameId we have already auto-popped the winner modal for, so
  // subsequent contract revisions (e.g. after Withdraw) do not re-open it.
  const winnerShownForGameRef = useRef<string | null>(null)
  const canceledSeenMarkedRef = useRef(false)

  const fetchChessContract = useCallback(async (): Promise<SmartContract<typeof ChessContract>> => {
    const latest = await computer.latest(gameId)
    return computer.sync<typeof ChessContract>(latest)
  }, [computer, gameId])

  // Reset per-game UI state when navigating between games.
  useEffect(() => {
    winnerShownForGameRef.current = null
    setWinnerData(null)
    setHasWithdrawn(false)
    setCreatorRefunded(false)
    canceledSeenMarkedRef.current = false
  }, [gameId])

  // Detect whether my TBC777 token has already claimed against the current
  // chess revision, so we can hide the Withdraw button after a successful
  // withdraw (and on page refresh of an already-claimed game).
  useEffect(() => {
    if (!chessContract) {
      setHasWithdrawn(false)
      return
    }

    const myPubKey = computer.getPublicKey()
    const myTokenId =
      myPubKey === chessContract.publicKeyW ? chessContract.tokenIdW : chessContract.tokenIdB

    if (!myTokenId || chessContract.withdraws.length === 0) {
      setHasWithdrawn(false)
      return
    }
    if (!chessContract.withdraws.some(([, id]) => id === myTokenId)) {
      setHasWithdrawn(false)
      return
    }

    let cancelled = false
    ;(async () => {
      try {
        // Withdraws are made against the first payout revision, not the tip.
        const chessRev = await getPayoutRev(computer, chessContract._id)
        const latestTokenRev = await computer.latest(myTokenId)
        const token = (await computer.sync(latestTokenRev)) as { withdrawn?: string[] }
        if (cancelled) return
        const withdrawn = token.withdrawn ?? []
        setHasWithdrawn(withdrawn.includes(chessRev))
      } catch (error) {
        if (!cancelled) {
          console.error('Failed to read token withdrawn state:', error)
          setHasWithdrawn(false)
        }
      }
    })()

    return () => {
      cancelled = true
    }
  }, [chessContract, computer])

  useEffect(() => {
    if (!chessContract) {
      setCreatorRefunded(false)
      return
    }
    let cancelled = false
    ;(async () => {
      const refunded = await isCreatorRefunded(computer, chessContract)
      if (!cancelled) setCreatorRefunded(refunded)
    })()
    return () => {
      cancelled = true
    }
  }, [chessContract, computer])

  useEffect(() => {
    if (!chessContract || !creatorRefunded) return
    if (chessContract.publicKeyB !== computer.getPublicKey()) return
    if (chessContract.canceledSeen || canceledSeenMarkedRef.current) return
    canceledSeenMarkedRef.current = true
    const helper = ChessContractHelper.fromModSpecs(
      computer,
      VITE_CHESS_GAME_MOD_SPEC,
      VITE_CHESS_USER_MOD_SPEC,
      VITE_TBC20_MOD_SPEC,
    )
    helper.markCanceledSeen(chessContract._id).catch((err) => {
      console.error('Failed to mark canceled game as seen:', err)
      canceledSeenMarkedRef.current = false
    })
  }, [chessContract, creatorRefunded, computer])

  // Compute winner data when game ends (this also mounts <Modal.Component /> below).
  useEffect(() => {
    if (!chessContract) return
    if (!isFullyFunded(chessContract)) return
    if (!isGameOver(chessContract, creatorRefunded)) return

    const chessLib = new ChessLib(chessContract.fen)
    const isDraw = chessLib.isGameOver() && !chessLib.isCheckmate()
    const winnerPubKey = getWinnerPubKey(chessContract) || ''
    const totalPot = chessContract.wagerAmount * 2n
    const wagerAmount = isDraw ? chessContract.wagerAmount.toString() : totalPot.toString()
    const userPubKey = computer.getPublicKey()

    // Avoid creating a new state object on every contract revision (which would
    // re-trigger the show-modal effect below). Only update if something changed.
    setWinnerData((prev) => {
      if (
        prev &&
        prev.winnerPubKey === winnerPubKey &&
        prev.userPubKey === userPubKey &&
        prev.wagerAmount === wagerAmount &&
        prev.isDraw === isDraw
      ) {
        return prev
      }
      return { winnerPubKey, userPubKey, wagerAmount, isDraw }
    })
  }, [chessContract, computer, creatorRefunded])

  // Show the modal at most once per game, after winnerData is in state so the
  // modal element exists in the DOM (Modal.showModal looks it up by id).
  useEffect(() => {
    if (!winnerData) return
    if (!gameId) return
    if (winnerShownForGameRef.current === gameId) return
    winnerShownForGameRef.current = gameId
    Modal.showModal(winnerModal)
  }, [winnerData, gameId])

  const syncChessContract = useCallback(async () => {
    try {
      if (gameId) {
        const cc = await fetchChessContract()
        setChessContract(cc)
        setGame(new ChessLib(cc.fen))
        if (isFullyFunded(cc)) {
          setOrientation(cc.publicKeyW === computer.getPublicKey() ? 'white' : 'black')
        }
        const walletBalance = await computer.getBalance()
        setBalance(walletBalance.balance as bigint)
      }
    } catch (error) {
      console.error('Error fetching contract:', error)
    }
  }, [gameId, computer, fetchChessContract])

  // Check user account on mount
  useEffect(() => {
    const fetch = async () => {
      showLoader(true)
      try {
        const [userRev] = await computer.getOUTXOs({
          mod: VITE_CHESS_USER_MOD_SPEC,
          publicKey: computer.getPublicKey(),
        })
        if (!userRev) {
          Modal.showModal(creaetUserModal)
        } else {
          const userObj = await computer.sync<typeof User>(userRev)
          setUser(userObj)
        }
      } catch (error) {
        console.log(error)
      } finally {
        showLoader(false)
      }
    }
    if (Auth.isLoggedIn()) fetch()
  }, [computer])

  // Load game on mount / gameId change
  useEffect(() => {
    const fetch = async () => {
      showLoader(true)
      try {
        if (gameId) {
          const cc = await fetchChessContract()
          setChessContract(cc)
          setChessContractId(cc._id)
          setGame(new ChessLib(cc.fen))
          if (isFullyFunded(cc)) {
            setOrientation(cc.publicKeyW === computer.getPublicKey() ? 'white' : 'black')
          }
          const walletBalance = await computer.getBalance()
          setBalance(walletBalance.balance as bigint)
        }
      } catch (error) {
        console.log(error)
      } finally {
        showLoader(false)
      }
    }
    fetch()
  }, [computer, gameId])

  // Subscribe to chess contract updates
  useEffect(() => {
    let close: () => void
    if (chessContractId) {
      const subscribeToComputer = async () => {
        close = await computer.subscribe(chessContractId, async (rev) => {
          if (rev) syncChessContract()
        })
      }
      subscribeToComputer()
    }
    return () => {
      if (close) close()
    }
  }, [chessContractId])

  const helper = ChessContractHelper.fromModSpecs(
    computer,
    VITE_CHESS_GAME_MOD_SPEC,
    VITE_CHESS_USER_MOD_SPEC,
    VITE_TBC20_MOD_SPEC,
  )

  const publishMove = async (from: Square, to: Square, promotion: string) => {
    if (!chessContract) throw new Error('Chess contract is not defined.')
    await helper.move(chessContract, from, to, promotion)
    notifyGamesUpdated()
  }

  const handleError = (error: unknown) => {
    if (error instanceof Error) {
      toast.error(error.message)
      syncChessContract()
    }
  }

  const onDropSync = (from: Square, to: Square, piece: Piece) => {
    if (!chessContract) return false
    if (!isFullyFunded(chessContract)) return false
    if (isGameOver(chessContract)) return false
    if (chessContract._owners[0] !== computer.getPublicKey()) return false

    try {
      const promotion = piece && piece[1] ? piece[1].toLocaleLowerCase() : 'q'
      const chessGameInstance = new ChessLib(chessContract.fen)
      chessGameInstance.move({ from, to, promotion })
      setGame(new ChessLib(chessGameInstance.fen()))
      publishMove(from, to, promotion).catch(handleError)
      return true
    } catch (error) {
      handleError(error)
      return false
    }
  }

  const canMove =
    !!game &&
    !!chessContract &&
    isFullyFunded(chessContract) &&
    !isGameOver(chessContract) &&
    chessContract._owners[0] === computer.getPublicKey()

  const playNewGame = () => {
    const id = !Auth.isLoggedIn() ? signInModal : !user ? creaetUserModal : newGameModal
    // The shared dialog stays mounted, so Radix treats the click that opens it
    // as an outside press and closes it on the same turn.
    window.setTimeout(() => Modal.showModal(id), 0)
  }

  const createAccount = () => {
    window.setTimeout(() => Modal.showModal(creaetUserModal), 0)
  }

  const withdrawTokens = async () => {
    if (!chessContract) return
    try {
      showLoader(true)
      const myPubKey = computer.getPublicKey()
      const myTokenId =
        myPubKey === chessContract.publicKeyW ? chessContract.tokenIdW : chessContract.tokenIdB
      // Helper waits for the payout revision to confirm before auditing deposits.
      toast.info('Waiting for the game result to confirm, then withdrawing…')
      await helper.withdrawTokens(myTokenId, chessContract._id)
      await syncChessContract()
      notifyGamesUpdated()
      toast.success('Tokens withdrawn successfully!')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error withdrawing tokens')
    } finally {
      showLoader(false)
    }
  }

  const resign = async () => {
    if (!chessContract) return
    try {
      showLoader(true)
      await helper.resign(chessContract._id)
      await syncChessContract()
      notifyGamesUpdated()
      toast.success('You resigned. Your opponent can now withdraw the pot.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error resigning')
    } finally {
      showLoader(false)
    }
  }

  const cancelChallenge = async () => {
    if (!chessContract) return
    try {
      setIsCancelling(true)
      showLoader(true)
      // Cancel sets withdraws, then waits for confirmation, then TBC777 withdraw.
      toast.info('Cancelling challenge and waiting for confirmation before refund…')
      await helper.cancelGameAndWithdraw(chessContract._id)
      if (document.getElementById(winnerModal)) {
        Modal.hideModal(winnerModal)
      }
      winnerShownForGameRef.current = null
      setWinnerData(null)
      setChessContract(null)
      setChessContractId('')
      setGame(null)
      setGameId('')
      notifyGamesUpdated()
      if (params.id) navigate('/')
      toast.success('Challenge cancelled. Your wager has been refunded.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Error cancelling challenge')
      await syncChessContract()
    } finally {
      setIsCancelling(false)
      showLoader(false)
    }
  }

  return (
    <div className="w-full">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8 lg:grid-cols-4 lg:gap-12">
        {/* Left Column */}
        <div className="order-3 space-y-4 text-foreground md:order-3 md:col-span-1 lg:order-1">
          <Button type="button" variant="outline" className="w-full" onClick={playNewGame}>
            New Game
          </Button>
          <GameListsProvider setUser={setUser}>
            <div>
              <ActiveTurnsList setGameId={setGameId} />
            </div>
            <div>
              <ChallengeListWrapper user={user} />
            </div>
            <div>
              <MyGamesList setGameId={setGameId} />
            </div>
          </GameListsProvider>
        </div>

        {/* Chessboard Column */}
        <div className="order-1 flex flex-col items-center space-y-2 px-4 md:order-1 md:col-span-2 lg:order-2 lg:col-span-2">
          {creatorRefunded ? (
            <CanceledChallengePanel />
          ) : chessContract && !helper.isGameStarted(chessContract) ? (
            <WaitingForOpponent
              chessContract={chessContract}
              helper={helper}
              onCancel={cancelChallenge}
              isCancelling={isCancelling}
            />
          ) : game ? (
            <>
              <div className="w-full">
                <p className="text-lg font-bold text-muted-foreground">
                  {orientation === 'white' ? chessContract!.nameB : chessContract!.nameW}
                </p>
              </div>

              <Card className="w-full overflow-visible py-0">
                <Chessboard
                  position={game.fen()}
                  onPieceDrop={onDropSync}
                  boardOrientation={orientation}
                  arePiecesDraggable={canMove}
                />
              </Card>

              <div className="w-full">
                <p className="text-lg font-bold text-muted-foreground">
                  {orientation === 'white' ? chessContract!.nameW : chessContract!.nameB}
                </p>
              </div>
            </>
          ) : (
            <Card className="w-full overflow-visible py-0">
              <Chessboard />
            </Card>
          )}
        </div>

        {/* Right Column: game info + actions */}
        <div className="order-2 pt-4 md:order-2 md:col-span-1 lg:order-3">
          <Card className="mb-4">
            <CardContent>
              {user ? (
                <h3 className="text-center text-xl font-bold text-muted-foreground">{user.name}</h3>
              ) : (
                <Button type="button" variant="outline" className="w-full" onClick={createAccount}>
                  Create Account
                </Button>
              )}
            </CardContent>
          </Card>

          {chessContract && (
            <>
              {game && helper.isGameStarted(chessContract) && (
                <Card className="mb-4">
                  <CardContent>
                    <dl className="divide-y divide-border">
                      <div className="flex flex-col pb-3">
                        <dt className="text-sm font-medium text-muted-foreground">Current Player</dt>
                        <dd className="text-lg font-semibold">{currentPlayer(game.fen())}</dd>
                      </div>
                      <div className="flex flex-col py-3">
                        <dt className="text-sm font-medium text-muted-foreground">State</dt>
                        <dd className="text-lg font-semibold">{getGameState(chessContract)}</dd>
                      </div>
                      <div className="flex flex-col py-3">
                        <dt className="text-sm font-medium text-muted-foreground">Wager</dt>
                        <dd className="text-lg font-semibold">
                          {chessContract.wagerAmount?.toString() ?? '—'} tokens each
                        </dd>
                      </div>
                      <div className="flex flex-col py-3">
                        <dt className="text-sm font-medium text-muted-foreground">Balance (LTC)</dt>
                        <dd className="text-lg font-semibold">
                          {bigIntToStr(balance)} {computer.getChain()}
                        </dd>
                      </div>
                      <div className="flex flex-col pt-3">
                        <ActionButtons
                          chessContract={chessContract}
                          computer={computer}
                          hasWithdrawn={hasWithdrawn}
                          onWithdraw={withdrawTokens}
                          onResign={resign}
                        />
                      </div>
                    </dl>
                  </CardContent>
                </Card>
              )}
              {helper.isGameStarted(chessContract) && (
                <Card>
                  <CardContent>
                    <h3 className="mb-3 text-center text-xl font-bold text-muted-foreground">
                      Move History
                    </h3>
                    <ListLayout listOfMoves={chessContract.sans} />
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </div>
      </div>

      {winnerData && (
        <Modal.Component
          title={'Game Over'}
          content={WinnerModal}
          contentData={winnerData}
          id={winnerModal}
        />
      )}

      <NewGameModal />
      <CreateUserModal setUser={setUser} currentBalance={balance} />
    </div>
  )
}
