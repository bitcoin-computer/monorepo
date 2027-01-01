import { useCallback, useContext, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { ComputerContext, explainNodeError } from '@bitcoin-computer/components'
import TransactionTable from './TransactionTable'
import { TableTxs } from '../types/common'

export default function Transactions() {
  const computer = useContext(ComputerContext)
  const [txs, setTxs] = useState<TableTxs | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'sent' | 'received'>('sent')

  const updateTxs = useCallback(async () => {
    try {
      setTxs(await computer.listTxs())
      setError(null)
    } catch (error) {
      setError(explainNodeError(error) || 'Could not load transactions.')
    }
  }, [computer])

  useEffect(() => {
    void updateTxs()
  }, [updateTxs])

  const tabClass = (selected: boolean) =>
    [
      'border-b-2 px-4 py-2.5 text-sm leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--ring)]',
      selected
        ? 'border-primary font-bold text-[var(--bc-text-heading)]'
        : 'border-transparent text-muted-foreground hover:text-foreground',
    ].join(' ')

  return (
    <>
      <h1 className="flex items-center gap-1 text-[32px] leading-10 font-bold tracking-[-0.01em]">
        Transactions
        <button
          type="button"
          onClick={() => void updateTxs()}
          className="bc-icon-button ml-1"
          aria-label="Refresh"
        >
          <RefreshCw className="size-4" />
        </button>
      </h1>
      <p className="mt-2 mb-8 max-w-xl text-sm leading-5 text-muted-foreground">
        Payments this wallet has sent and received.
      </p>

      {error && (
        <p className="bc-alert mb-4" role="alert">
          {error}
        </p>
      )}

      {txs === null && !error ? (
        <div className="bc-panel p-4" aria-busy="true">
          <span className="sr-only">Loading transactions</span>
          <span className="bc-skeleton h-4 w-full" />
          <span className="bc-skeleton mt-3 h-4 w-4/5" />
        </div>
      ) : null}

      {txs && (
        <>
          <div className="mb-4 border-b border-border">
            <div className="flex flex-wrap text-sm font-medium" role="tablist" aria-label="Transactions">
              <button
                type="button"
                role="tab"
                id="sent-tab"
                aria-selected={tab === 'sent'}
                aria-controls="profile"
                className={tabClass(tab === 'sent')}
                onClick={() => setTab('sent')}
              >
                Sent
              </button>
              <button
                type="button"
                role="tab"
                id="received-tab"
                aria-selected={tab === 'received'}
                aria-controls="dashboard"
                className={tabClass(tab === 'received')}
                onClick={() => setTab('received')}
              >
                Received
              </button>
            </div>
          </div>

          {tab === 'sent' ? (
            <div id="profile" role="tabpanel" aria-labelledby="sent-tab">
              <TransactionTable txs={txs.sentTxs} chain={computer.getChain()} />
            </div>
          ) : (
            <div id="dashboard" role="tabpanel" aria-labelledby="received-tab">
              <TransactionTable txs={txs.receivedTxs} chain={computer.getChain()} />
            </div>
          )}
        </>
      )}
    </>
  )
}
