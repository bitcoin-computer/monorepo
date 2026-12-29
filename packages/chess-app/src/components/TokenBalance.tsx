import { useContext, useEffect, useState } from 'react'
import { Computer } from '@bitcoin-computer/lib'
import { ComputerContext, InlineAlert, UtilsContext } from '@bitcoin-computer/components'
import { Auth } from '@bitcoin-computer/components'
import { Modal } from '@bitcoin-computer/components'
import { VITE_TBC20_MOD_SPEC } from '../constants/modSpecs'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { signInModal } from './Navbar'

const TOKEN_CLAIM_AMOUNT = 30n
const MINTER_MNEMONIC = import.meta.env.VITE_MINTER_MNEMONIC as string | undefined
const CHESS_TOKEN_ID = import.meta.env.VITE_CHESS_TOKEN_ID as string | undefined

interface TokenInfo {
  _id: string
  _rev: string
  _root: string
  amount: bigint
  name?: string
}

function isTokenInfo(value: unknown): value is TokenInfo {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<TokenInfo>

  return (
    typeof candidate._id === 'string' &&
    typeof candidate._rev === 'string' &&
    typeof candidate._root === 'string' &&
    typeof candidate.amount === 'bigint'
  )
}

function TokenRow({ token }: { token: TokenInfo }) {
  return (
    <div className="flex items-center justify-between rounded-lg bg-muted p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-foreground">{token.name ?? 'Token'}</p>
        <p className="truncate text-xs text-muted-foreground" title={token._root || 'unknown'}>
          Root: {token._root ? `${token._root.slice(0, 20)}…` : 'unknown'}
        </p>
      </div>
      <span className="ml-4 text-lg font-bold whitespace-nowrap text-[var(--bc-success-500)]">
        {token.amount.toString()}
      </span>
    </div>
  )
}

export function TokenBalance() {
  const computer = useContext(ComputerContext)
  const { showLoader, toast } = UtilsContext.useUtilsComponents()
  const [tokens, setTokens] = useState<TokenInfo[]>([])
  const [totalBalance, setTotalBalance] = useState<bigint>(0n)
  const [loading, setLoading] = useState(false)
  const [claiming, setClaiming] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const fetchTokens = async () => {
    if (!Auth.isLoggedIn()) return
    setLoading(true)
    setLoadError(null)
    showLoader(true)
    try {
      const tokenRevs = await computer.getOUTXOs({
        mod: VITE_TBC20_MOD_SPEC,
        publicKey: computer.getPublicKey(),
      })
      console.log('tokenRevs: ', tokenRevs)
      const synced: unknown[] = await Promise.all(tokenRevs.map((rev) => computer.sync(rev)))

      const tokenInfos: TokenInfo[] = synced.filter(isTokenInfo)
      console.log('tokenInfos: ', tokenInfos)
      setTokens(tokenInfos)
      setTotalBalance(tokenInfos.reduce((sum, t) => sum + t.amount, 0n))
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load tokens')
    } finally {
      setLoading(false)
      showLoader(false)
    }
  }

  useEffect(() => {
    fetchTokens()
  }, [computer])

  const claimTokens = async () => {
    if (!MINTER_MNEMONIC || !CHESS_TOKEN_ID) {
      toast.error('Token distributor is not configured yet. Run deploy first.')
      return
    }

    setClaiming(true)
    showLoader(true)
    try {
      const minter = new Computer({
        chain: import.meta.env.VITE_CHAIN,
        network: import.meta.env.VITE_NETWORK,
        url: import.meta.env.VITE_URL,
        mnemonic: MINTER_MNEMONIC,
      })

      const latestRev = await minter.latest(CHESS_TOKEN_ID)
      const { tx } = await minter.encode({
        exp: `token.transfer('${computer.getPublicKey()}', ${TOKEN_CLAIM_AMOUNT}n)`,
        env: { token: latestRev },
        mod: VITE_TBC20_MOD_SPEC,
      })
      await minter.broadcast(tx)
      toast.success(`Sent ${TOKEN_CLAIM_AMOUNT.toString()} tokens to your wallet`)
      await fetchTokens()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to claim tokens')
    } finally {
      setClaiming(false)
      showLoader(false)
    }
  }

  if (!Auth.isLoggedIn()) {
    return (
      <div className="mt-20 flex flex-col items-center justify-center space-y-4">
        <p className="text-lg text-muted-foreground">Sign in to view your token balance.</p>
        <Button
          type="button"
          onClick={() => {
            window.setTimeout(() => Modal.showModal(signInModal), 0)
          }}
        >
          Sign In
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto mt-8 max-w-lg px-4">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">My Token Balance</h1>
        <div className="flex items-center gap-2">
          <Button type="button" onClick={claimTokens} disabled={claiming || loading}>
            {claiming ? 'Claiming...' : 'Get Tokens'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={fetchTokens}
            disabled={loading || claiming}
            aria-label="Refresh"
          >
            <RefreshCw className={loading ? 'animate-spin' : ''} />
          </Button>
        </div>
      </div>

      {loadError ? (
        <InlineAlert variant="error" className="mb-4" onDismiss={() => setLoadError(null)}>
          {loadError}
        </InlineAlert>
      ) : null}

      <Card className="mb-6 bg-primary text-primary-foreground ring-0">
        <CardContent>
          <p className="mb-1 text-sm font-medium opacity-80">Total Balance</p>
          <p className="text-4xl font-bold">{totalBalance.toString()}</p>
          <p className="mt-1 text-sm opacity-70">tokens across {tokens.length} UTXO(s)</p>
        </CardContent>
      </Card>

      {tokens.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            {loading ? (
              <p className="text-muted-foreground">Loading…</p>
            ) : (
              <>
                <p className="mb-1 font-medium text-muted-foreground">No tokens found</p>
                <p className="text-sm text-muted-foreground">
                  Tokens will appear here once you receive them.
                </p>
              </>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card className="gap-0 overflow-hidden py-0">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-sm font-semibold tracking-wide text-muted-foreground uppercase">
              Token UTXOs
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 py-4">
            {tokens.map((token) => (
              <TokenRow key={token._rev} token={token} />
            ))}
          </CardContent>
        </Card>
      )}

      <div className="mt-6 rounded-lg border border-border bg-[var(--bc-status-info-bg)] p-4">
        <p className="text-xs text-[var(--bc-status-info-text)]">
          <span className="font-semibold">How tokens work:</span> Tokens are wagered when you create
          or join a chess game. The winner receives both wagers. Tokens locked in active games will
          appear here after you withdraw them.
        </p>
      </div>
    </div>
  )
}
