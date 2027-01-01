import { bigIntToStr } from '@bitcoin-computer/components'
import { Link } from 'react-router-dom'
import type { TableTx } from '../types/common'
import { shortenMiddle } from './format'

function TransactionRow({ tx }: { tx: TableTx }) {
  const label = shortenMiddle(tx.txId)
  return (
    <tr className="border-b border-border last:border-0 transition-colors hover:bg-[color-mix(in_srgb,var(--bc-text-primary)_5%,transparent)]">
      <th scope="row" className="px-4 py-3 text-left font-normal">
        <Link
          to={`/transactions/${tx.txId}`}
          className="bc-mono break-all text-[var(--bc-text-link)] underline-offset-[3px] hover:underline"
          title={tx.txId}
        >
          {label}
        </Link>
      </th>
      <td className="px-4 py-3 text-right text-sm leading-5 tabular-nums text-foreground">
        {bigIntToStr(tx.satoshis)}
      </td>
    </tr>
  )
}

export default function TransactionTable({ txs, chain }: { txs: TableTx[]; chain?: string }) {
  return (
    <div className="bc-panel relative overflow-x-auto">
      <table className="w-full text-left text-sm text-muted-foreground">
        <thead className="bg-[var(--bc-surface-alt)]">
          <tr>
            <th scope="col" className="bc-kicker px-4 py-3 text-left">
              Transaction Id
            </th>
            <th scope="col" className="bc-kicker px-4 py-3 text-right">
              {chain ? `Amount (${chain})` : 'Amount'}
            </th>
          </tr>
        </thead>
        <tbody>
          {txs.length === 0 ? (
            <tr>
              <td colSpan={2} className="px-4 py-10 text-center text-sm leading-5 text-muted-foreground">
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
