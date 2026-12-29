import { bigIntToStr } from '@bitcoin-computer/components'
import type { TableTx } from '../types/common'

function TranactionRow({ tx }: { tx: TableTx }) {
  return (
    <tr className="border-b border-border bg-card">
      <th scope="row" className="px-6 py-4 font-medium whitespace-nowrap text-foreground">
        {tx.txId}
      </th>
      <td className="px-6 py-4">{bigIntToStr(tx.satoshis)}</td>
    </tr>
  )
}

export default function TransactionTable({ txs }: { txs: TableTx[] }) {
  return (
    <div className="relative overflow-x-auto">
      <table className="w-full text-left text-sm text-muted-foreground rtl:text-right">
        <thead className="bg-muted text-xs text-muted-foreground uppercase">
          <tr>
            <th scope="col" className="px-6 py-3">
              Transaction Id
            </th>
            <th scope="col" className="px-6 py-3">
              Amount
            </th>
          </tr>
        </thead>
        <tbody>
          {txs.map((tx) => (
            <TranactionRow tx={tx} key={tx.txId} />
          ))}
        </tbody>
      </table>
    </div>
  )
}
