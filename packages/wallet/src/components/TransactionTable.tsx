import { bigIntToStr } from '@bitcoin-computer/components'
import { Link } from 'react-router-dom'
import type { TableTx } from '../types/common'
import { shortenMiddle } from './format'

function TransactionRow({ tx }: { tx: TableTx }) {
  const label = shortenMiddle(tx.txId)
  return (
    <tr className="border-b border-border bg-card">
      <th scope="row" className="px-4 py-3 font-medium text-foreground">
        <Link
          to={`/transactions/${tx.txId}`}
          className="font-mono text-sm break-all hover:text-primary"
          title={tx.txId}
        >
          {label}
        </Link>
      </th>
      <td className="px-4 py-3 tabular-nums">{bigIntToStr(tx.satoshis)}</td>
    </tr>
  )
}

export default function TransactionTable({ txs, chain }: { txs: TableTx[]; chain?: string }) {
  return (
    <div className="relative overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm text-muted-foreground">
        <thead className="bg-muted text-xs text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-4 py-3">
              Transaction Id
            </th>
            <th scope="col" className="px-4 py-3">
              {chain ? `Amount (${chain})` : 'Amount'}
            </th>
          </tr>
        </thead>
        <tbody>
          {txs.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-4 py-8 text-center text-sm text-muted-foreground">
                No transactions yet.
              </td>
            </tr>
          ) : (
            txs.map((tx) => <TransactionRow tx={tx} key={tx.txId} />)
          )}
        </tbody>
      </table>
    </div>
  )
}
