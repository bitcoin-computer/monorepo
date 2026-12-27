import { ComputerContext, bigIntToStr, explainNodeError } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { useCallback, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { chainName, onBalanceRefresh, requestBalanceRefresh, shortenMiddle } from './format'
import { NetworkNote } from './NetworkBadge'
import { PageHeader } from './PageHeader'

type TxRow = { txId: string; satoshis: bigint }

export function Home() {
  const computer = useContext(ComputerContext)
  return (
    <>
      <PageHeader
        title="Wallet"
        description={`Your ${chainName(computer.getChain())} balance, objects, and recent payments.`}
      />
      <div className="mb-6">
        <NetworkNote chain={computer.getChain()} network={computer.getNetwork()} />
      </div>
      <Balance computer={computer} />
      <ObjectsPreview computer={computer} />
      <Recent computer={computer} />
    </>
  )
}

function Balance({ computer }: { computer: Computer }) {
  const [balance, setBalance] = useState<bigint | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [funding, setFunding] = useState(false)
  const regtest = computer.getNetwork() === 'regtest'

  const updateBalance = useCallback(async () => {
    try {
      setBalance((await computer.getBalance()).balance)
      setError(null)
    } catch (caught) {
      setError(explainNodeError(caught) || 'Could not load the balance.')
    }
  }, [computer])

  useEffect(() => {
    void updateBalance()
    return onBalanceRefresh(() => void updateBalance())
  }, [updateBalance])

  const fund = async () => {
    setFunding(true)
    try {
      await computer.faucet(1e8)
      setBalance((await computer.getBalance()).balance)
      setError(null)
      requestBalanceRefresh()
    } catch (caught) {
      setError(explainNodeError(caught) || 'Could not fund this wallet.')
    } finally {
      setFunding(false)
    }
  }

  return (
    <section className="mb-8 rounded-lg border border-border bg-card p-5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Balance</p>
      <p className="mt-1 text-4xl font-semibold tracking-tight text-foreground tabular-nums">
        {balance !== null ? `${bigIntToStr(balance)} ${computer.getChain()}` : '—'}
      </p>
      {error ? (
        <p className="mt-2 text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Button asChild className="sm:min-w-28">
          <Link to="/send">
            <ArrowUpRight />
            Send
          </Link>
        </Button>
        <Button asChild variant="outline" className="sm:min-w-28">
          <Link to="/receive">
            <ArrowDownLeft />
            Receive
          </Link>
        </Button>
        {regtest ? (
          <Button type="button" variant="outline" onClick={() => void fund()} disabled={funding}>
            {funding ? 'Funding…' : 'Fund'}
          </Button>
        ) : null}
      </div>
    </section>
  )
}

function ObjectsPreview({ computer }: { computer: Computer }) {
  const [count, setCount] = useState<number | null>(null)
  const [sample, setSample] = useState<string[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    computer
      .getOUTXOs({
        publicKey: computer.getPublicKey(),
        isObject: true,
        limit: 4,
        verbosity: 1,
        order: 'DESC',
      })
      .then((rows) => {
        if (!live) return
        setCount(rows.length)
        setSample(rows.slice(0, 3).map((row) => row.rev))
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!live) return
        setError(explainNodeError(caught) || 'Could not load smart objects.')
      })
    return () => {
      live = false
    }
  }, [computer])

  return (
    <section className="mb-8">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold text-foreground">Smart objects</h3>
        <Link to="/objects" className="text-sm font-medium text-primary hover:underline">
          View all
        </Link>
      </div>
      <p className="mb-3 text-sm text-muted-foreground">
        A smart object is application state you own on {chainName(computer.getChain())}. An app
        updates it by asking this wallet to sign, and you see the new values before you confirm.
      </p>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {count === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
          No smart objects yet.
        </p>
      ) : null}
      {sample.length > 0 ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {sample.map((rev) => (
            <li key={rev} className="px-4 py-3">
              <Link
                to="/objects"
                className="font-mono text-sm text-foreground hover:text-primary"
                title={rev}
              >
                {shortenMiddle(rev, 10, 8)}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function Recent({ computer }: { computer: Computer }) {
  const [rows, setRows] = useState<TxRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    computer
      .listTxs()
      .then((txs) => {
        if (!live) return
        setRows([...txs.receivedTxs, ...txs.sentTxs].slice(0, 5))
        setError(null)
      })
      .catch((caught: unknown) => {
        if (!live) return
        setError(explainNodeError(caught) || 'Could not load transactions.')
      })
    return () => {
      live = false
    }
  }, [computer])

  return (
    <section>
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-base font-semibold text-foreground">Recent activity</h3>
        <Link to="/transactions" className="text-sm font-medium text-primary hover:underline">
          View all
        </Link>
      </div>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
      {rows && rows.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
          No transactions yet.
        </p>
      ) : null}
      {rows && rows.length > 0 ? (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {rows.map((tx) => (
            <li key={tx.txId} className="flex items-center justify-between gap-3 px-4 py-3">
              <Link
                to={`/transactions/${tx.txId}`}
                className="truncate font-mono text-sm text-foreground hover:text-primary"
                title={tx.txId}
              >
                {shortenMiddle(tx.txId)}
              </Link>
              <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                {bigIntToStr(tx.satoshis)} {computer.getChain()}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
