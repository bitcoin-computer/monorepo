import { useContext } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ComputerContext, bigIntToStr, InlineAlert } from '@bitcoin-computer/components'
import { Button } from '@/components/ui/button'
import { CopyButton } from './ui/CopyButton'
import { EmptyState } from './ui/EmptyState'
import { HexLink } from './ui/HexLink'
import { PageHeader, SectionTitle, StatCard } from './ui/PageHeader'
import { DataTable, TableRow, TableSkeleton, tdClass } from './ui/data-list'
import { useAsync } from '../hooks/useAsync'

export function Utxos() {
  const params = useParams()
  const address = params.address || ''
  const computer = useContext(ComputerContext)
  const chain = computer.getChain()

  const { data, loading, error, reload } = useAsync(async () => {
    if (!address) throw new Error('No address provided')
    const response = await computer.getUTXOs({
      address,
      verbosity: 1,
      isObject: false,
    })
    return {
      utxos: response,
      totalAmount: response.reduce((total, unspent) => total + unspent.satoshis, 0n),
    }
  }, [computer, address])

  const utxos = data?.utxos ?? []
  const totalAmount = data?.totalAmount ?? 0n

  return (
    <div className="w-full space-y-4">
      <PageHeader
        eyebrow="Address"
        title={address || '—'}
        monoTitle
        actions={address ? <CopyButton text={address} label="Copy" /> : null}
      />

      <section className="grid grid-cols-3 gap-2 sm:gap-3">
        <StatCard label="Balance">
          {loading ? (
            <div className="h-5 w-20 bg-muted rounded animate-pulse" />
          ) : (
            <>
              {bigIntToStr(totalAmount)}{' '}
              <span className="text-xs font-medium text-muted-foreground">{chain}</span>
            </>
          )}
        </StatCard>
        <StatCard label="UTXOs">
          {loading ? (
            <div className="h-5 w-8 bg-muted rounded animate-pulse" />
          ) : (
            utxos.length
          )}
        </StatCard>
        <StatCard label="Network">
          <span className="capitalize">{computer.getNetwork()}</span>
        </StatCard>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <SectionTitle>Unspent outputs</SectionTitle>
          <Button type="button" variant="link" size="sm" onClick={() => reload()} disabled={loading}>
            Refresh
          </Button>
        </div>

        {loading ? <TableSkeleton rows={3} /> : null}

        {error && !loading ? <InlineAlert variant="error">{error}</InlineAlert> : null}

        {!loading && !error && utxos.length === 0 ? (
          <EmptyState title="No UTXOs">
            <p className="text-xs text-muted-foreground">
              No unspent payment outputs. Smart objects are listed under{' '}
              <Link to="/" className="font-medium text-[var(--bc-text-link)] hover:underline">
                Objects
              </Link>
              .
            </p>
          </EmptyState>
        ) : null}

        {!loading && utxos.length > 0 ? (
          <DataTable
            columns={[
              { key: 'tx', label: 'Transaction' },
              { key: 'vout', label: 'Vout' },
              { key: 'amount', label: 'Amount', className: 'text-right' },
              { key: 'outpoint', label: 'Outpoint' },
            ]}
          >
            {utxos.map((utxo) => {
              const [txId, vout] = utxo.rev.split(':')
              return (
                <TableRow key={utxo.rev}>
                  <td className={`${tdClass} font-mono text-xs`}>
                    <HexLink
                      to={`/transactions/${txId}`}
                      value={txId}
                      className="font-medium text-[var(--bc-text-link)] hover:underline"
                    />
                  </td>
                  <td className={tdClass}>{vout}</td>
                  <td className={`${tdClass} text-right font-mono text-xs whitespace-nowrap`}>
                    {bigIntToStr(utxo.satoshis)} {chain}
                  </td>
                  <td className={tdClass}>
                    <CopyButton text={utxo.rev} label="Copy" />
                  </td>
                </TableRow>
              )
            })}
          </DataTable>
        ) : null}
      </section>
    </div>
  )
}
