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
      'border-b-2 px-3 py-2 text-sm font-medium',
      selected ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
    ].join(' ')

  return (
    <>
      <h2 className="text-2xl font-semibold tracking-tight text-foreground">
        Transactions
        <button type="button" onClick={() => void updateTxs()} className="ml-2 inline align-middle" aria-label="Refresh">
          <RefreshCw className="inline size-4 text-muted-foreground" />
        </button>
      </h2>
      <p className="mt-1 mb-6 max-w-xl text-sm text-muted-foreground">
        Payments this wallet has sent and received.
      </p>

      {error && (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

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
