import { useCallback, useContext, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { ComputerContext, explainNodeError } from '@bitcoin-computer/components'
import TransactionTable from './TransactionTable'
import { TableTxs } from '../types/common'
import { Button } from '@/components/ui/button'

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
    updateTxs()
  }, [updateTxs])

  return (
    <>
      <div className="flex justify-between">
        <h2 className="mb-8 text-4xl font-bold text-foreground">
          Transactions
          <button type="button" onClick={updateTxs} className="ml-4 inline align-middle" aria-label="Refresh">
            <RefreshCw className="inline size-6 text-muted-foreground" />
          </button>
        </h2>
      </div>

      {error && (
        <p className="mb-4 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}

      {txs && (
        <>
          <div className="mb-4 border-b border-border">
            <div className="flex flex-wrap text-sm font-medium" role="tablist" aria-label="Transactions">
              <Button
                type="button"
                role="tab"
                id="sent-tab"
                variant={tab === 'sent' ? 'default' : 'ghost'}
                aria-selected={tab === 'sent'}
                aria-controls="profile"
                className="rounded-b-none"
                onClick={() => setTab('sent')}
              >
                Sent
              </Button>
              <Button
                type="button"
                role="tab"
                id="received-tab"
                variant={tab === 'received' ? 'default' : 'ghost'}
                aria-selected={tab === 'received'}
                aria-controls="dashboard"
                className="rounded-b-none"
                onClick={() => setTab('received')}
              >
                Received
              </Button>
            </div>
          </div>

          {tab === 'sent' ? (
            <div id="profile" role="tabpanel" aria-labelledby="sent-tab">
              <TransactionTable txs={txs.sentTxs} />
            </div>
          ) : (
            <div id="dashboard" role="tabpanel" aria-labelledby="received-tab">
              <TransactionTable txs={txs.receivedTxs} />
            </div>
          )}
        </>
      )}
    </>
  )
}
