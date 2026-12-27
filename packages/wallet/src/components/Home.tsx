import { ComputerContext, bigIntToStr, explainNodeError } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { useCallback, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { chainName, onBalanceRefresh, requestBalanceRefresh, shortenMiddle } from './format'
import { NetworkNote } from './NetworkBadge'
import { PageHeader, SectionHeader } from './PageHeader'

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
    <section className="bc-panel mb-8 p-5 sm:p-6">
      <p className="bc-kicker">Balance</p>
      <div className="mt-2 min-h-10" aria-busy={balance === null && !error}>
        {balance !== null ? (
          <p className="bc-amount">
            {bigIntToStr(balance)} {computer.getChain()}
          </p>
        ) : error ? (
          <p className="bc-amount">—</p>
        ) : (
          <>
            <span className="sr-only">Loading balance</span>
            <span className="bc-skeleton h-10 w-44" />
          </>
        )}
      </div>
      {error ? (
        <p className="bc-alert mt-4" role="alert">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-col gap-2 sm:flex-row">
        <Button asChild className="sm:min-w-32">
          <Link to="/send">
            <ArrowUpRight />
            Send
          </Link>
        </Button>
        <Button asChild variant="outline" className="sm:min-w-32">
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
    <section className="mb-10">
      <SectionHeader
        title="Smart objects"
        action={
          <Link to="/objects" className="bc-inline-link">
            View all
          </Link>
        }
      />
      <p className="mb-4 max-w-xl text-sm leading-5 text-muted-foreground">
        A smart object is application state you own on {chainName(computer.getChain())}. An app
        updates it by asking this wallet to sign, and you see the new values before you confirm.
      </p>
      {error ? (
        <p className="bc-alert" role="alert">
          {error}
        </p>
      ) : null}
      {count === null && !error ? (
        <div className="bc-panel p-4" aria-busy="true">
          <span className="sr-only">Loading smart objects</span>
          <span className="bc-skeleton h-4 w-48" />
          <span className="bc-skeleton mt-3 h-4 w-40" />
        </div>
      ) : null}
      {count === 0 ? (
        <p className="bc-empty">No smart objects yet.</p>
      ) : null}
      {sample.length > 0 ? (
        <ul className="bc-panel divide-y divide-border">
          {sample.map((rev) => (
            <li key={rev}>
              <Link
                to="/objects"
                className="bc-mono block px-4 py-3 text-foreground transition-colors hover:bg-[color-mix(in_srgb,var(--bc-text-primary)_5%,transparent)] hover:text-[var(--bc-text-link)]"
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
      <SectionHeader
        title="Recent activity"
        action={
          <Link to="/transactions" className="bc-inline-link">
            View all
          </Link>
        }
      />
      {error ? (
        <p className="bc-alert" role="alert">
          {error}
        </p>
      ) : null}
      {rows === null && !error ? (
        <div className="bc-panel p-4" aria-busy="true">
          <span className="sr-only">Loading transactions</span>
          <span className="bc-skeleton h-4 w-full" />
          <span className="bc-skeleton mt-3 h-4 w-4/5" />
        </div>
      ) : null}
      {rows && rows.length === 0 ? <p className="bc-empty">No transactions yet.</p> : null}
      {rows && rows.length > 0 ? (
        <ul className="bc-panel divide-y divide-border">
          {rows.map((tx) => (
            <li key={tx.txId}>
              <Link
                to={`/transactions/${tx.txId}`}
                className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-[color-mix(in_srgb,var(--bc-text-primary)_5%,transparent)]"
                title={tx.txId}
              >
                <span className="bc-mono truncate text-[var(--bc-text-link)]">{shortenMiddle(tx.txId)}</span>
                <span className="shrink-0 text-sm leading-5 tabular-nums text-foreground">
                  {bigIntToStr(tx.satoshis)} {computer.getChain()}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
