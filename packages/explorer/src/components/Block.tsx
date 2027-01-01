import { useContext } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ComputerContext, InlineAlert } from '@bitcoin-computer/components'
import { Button } from '@/components/ui/button'
import { formatTime, getBlock, resolveBlockHash, resolveNeighbors, txIdOf } from '../utils/rpc'
import { useAsync } from '../hooks/useAsync'
import { HexLink } from './ui/HexLink'
import { PageHeader } from './ui/PageHeader'
import { DataTable, TableRow, tdClass } from './ui/data-list'

function NeighborNav({ prevHash, nextHash }: { prevHash?: string; nextHash?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {prevHash ? (
        <Button variant="outline" asChild>
          <Link to={`/block/${prevHash}`} title={prevHash}>
            ← Previous
          </Link>
        </Button>
      ) : (
        <Button variant="outline" disabled>
          ← Previous
        </Button>
      )}
      {nextHash ? (
        <Button variant="outline" asChild>
          <Link to={`/block/${nextHash}`} title={nextHash}>
            Next →
          </Link>
        </Button>
      ) : (
        <Button variant="outline" disabled>
          Next →
        </Button>
      )}
    </div>
  )
}

export function Block() {
  const { id: rawId = '' } = useParams<{ id?: string }>()
  const computer = useContext(ComputerContext)

  const { data, loading, error } = useAsync(
    async () => {
      const hash = await resolveBlockHash(computer, rawId)
      const block = await getBlock(computer, hash)
      if (!block?.hash) throw new Error('Block not found')

      if (block.height == null) {
        try {
          const header = await computer.rpc('getblockheader', hash)
          if (header?.height != null) block.height = header.height
        } catch {
          // ignore
        }
      }

      const neighbors = await resolveNeighbors(computer, block)
      return { block, prevHash: neighbors.prevHash, nextHash: neighbors.nextHash }
    },
    [computer, rawId],
    Boolean(rawId),
  )

  const blockData = data?.block
  const txs = (blockData?.tx || []).map(txIdOf)

  return (
    <div className="w-full space-y-4">
      <PageHeader
        eyebrow="Block"
        title={blockData?.height != null ? `#${blockData.height}` : 'Detail'}
        actions={
          <Button variant="link" asChild>
            <Link to="/blocks">← All blocks</Link>
          </Button>
        }
      />

      {loading ? (
        <div className="animate-pulse space-y-3">
          <div className="h-28 rounded-lg bg-muted" />
          <div className="h-40 rounded-lg bg-muted" />
        </div>
      ) : null}

      {error && !loading ? (
        <InlineAlert variant="error" title="Could not load block">
          <p className="mb-2">{error}</p>
          <p className="font-mono text-xs break-all opacity-80">{rawId}</p>
        </InlineAlert>
      ) : null}

      {blockData && !loading ? (
        <>
          <NeighborNav prevHash={data?.prevHash} nextHash={data?.nextHash} />

          <dl className="text-foreground divide-y divide-border rounded-lg border border-border bg-card px-3">
            <div className="flex flex-col py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Hash
              </dt>
              <dd className="text-sm font-mono break-all">{blockData.hash}</dd>
            </div>
            {blockData.height != null ? (
              <div className="flex flex-col py-2.5">
                <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Height
                </dt>
                <dd className="text-sm font-medium tabular-nums">{blockData.height}</dd>
              </div>
            ) : null}
            <div className="flex flex-col py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Time
              </dt>
              <dd className="text-sm font-medium">{formatTime(blockData.time)}</dd>
            </div>
            <div className="flex flex-col py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Size
              </dt>
              <dd className="text-sm font-medium tabular-nums">
                {blockData.size != null ? Number(blockData.size).toLocaleString() : '—'}
              </dd>
            </div>
            {blockData.weight != null ? (
              <div className="flex flex-col py-2.5">
                <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  Weight
                </dt>
                <dd className="text-sm font-medium tabular-nums">
                  {Number(blockData.weight).toLocaleString()}
                </dd>
              </div>
            ) : null}
            <div className="flex flex-col py-2.5">
              <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">
                Transactions
              </dt>
              <dd className="text-sm font-medium tabular-nums">{txs.length}</dd>
            </div>
          </dl>

          <section>
            <h2 className="text-base sm:text-lg font-semibold text-foreground mb-2">
              Transactions
            </h2>
            <DataTable
              columns={[
                { key: 'i', label: '#' },
                { key: 'txid', label: 'Transaction ID' },
              ]}
              empty={txs.length === 0 ? 'No transactions' : undefined}
            >
              {txs.map((txid, i) => (
                <TableRow key={txid}>
                  <td className={`${tdClass} tabular-nums text-xs text-muted-foreground`}>{i}</td>
                  <td className={`${tdClass} font-mono text-xs`}>
                    <HexLink
                      to={`/transactions/${txid}`}
                      value={txid}
                      className="font-medium text-[var(--bc-text-link)] hover:underline break-all"
                      mobile={[12, 10]}
                      desktop="full"
                    />
                  </td>
                </TableRow>
              ))}
            </DataTable>
          </section>
        </>
      ) : null}
    </div>
  )
}
