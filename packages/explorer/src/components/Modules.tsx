import { useContext, useState } from 'react'
import { ModuleRecord } from '@bitcoin-computer/lib'
import { ComputerContext, InlineAlert } from '@bitcoin-computer/components'
import { formatTime } from '../utils/rpc'
import { useAsync } from '../hooks/useAsync'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { EmptyState } from './ui/EmptyState'
import { RevLink } from './ui/HexLink'
import { PageHeader } from './ui/PageHeader'
import { DataTable, Pager, TableRow, TableSkeleton, tdClass } from './ui/data-list'

type StorageFilter = '' | 'multisig' | 'taproot'
type ConfirmedFilter = '' | 'true' | 'false'
type OrderFilter = 'DESC' | 'ASC'

const MODULES_PER_PAGE = 20

function StatusCell({ row }: { row: ModuleRecord }) {
  if (row.blockHash) {
    return (
      <span className="text-[var(--bc-status-success-text)]">
        Confirmed
        {row.blockHeight != null ? (
          <span className="text-muted-foreground"> #{row.blockHeight}</span>
        ) : null}
      </span>
    )
  }
  return <span className="text-[var(--bc-status-warning-text)]">Mempool</span>
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  options: { value: string; label: string }[]
}) {
  return (
    <Label className="flex flex-col items-start gap-0.5 text-[11px] font-medium text-muted-foreground">
      {label}
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="h-8 w-[8.5rem] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Label>
  )
}

export function Modules() {
  const computer = useContext(ComputerContext)

  const [pageNum, setPageNum] = useState(0)
  const [order, setOrder] = useState<OrderFilter>('DESC')
  const [storageType, setStorageType] = useState<StorageFilter>('')
  const [isConfirmed, setIsConfirmed] = useState<ConfirmedFilter>('')

  const {
    data,
    loading: listLoading,
    error: listError,
  } = useAsync(async () => {
    const query: {
      verbosity: 1
      limit: number
      offset: number
      order: OrderFilter
      storageType?: 'multisig' | 'taproot'
      isConfirmed?: boolean
    } = {
      verbosity: 1,
      limit: MODULES_PER_PAGE + 1,
      offset: pageNum * MODULES_PER_PAGE,
      order,
    }
    if (storageType) query.storageType = storageType
    if (isConfirmed === 'true') query.isConfirmed = true
    if (isConfirmed === 'false') query.isConfirmed = false

    const result = await computer.getModules(query)
    return {
      rows: result.slice(0, MODULES_PER_PAGE),
      isNextAvailable: result.length > MODULES_PER_PAGE,
      isPrevAvailable: pageNum > 0,
      showEmpty: pageNum === 0 && result.length === 0,
    }
  }, [computer, pageNum, order, storageType, isConfirmed])

  const rows = data?.rows ?? []
  const isNextAvailable = data?.isNextAvailable ?? false
  const isPrevAvailable = data?.isPrevAvailable ?? false
  const showEmpty = data?.showEmpty ?? false

  const handleFilterChange = <T,>(setter: (v: T) => void, value: T) => {
    setPageNum(0)
    setter(value)
  }

  return (
    <div className="w-full space-y-4">
      <PageHeader
        title="Modules"
        subtitle="Deployed on-chain module sources"
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <FilterSelect
              label="Storage"
              value={storageType || 'all'}
              onChange={(value) =>
                handleFilterChange(setStorageType, value === 'all' ? '' : (value as StorageFilter))
              }
              options={[
                { value: 'all', label: 'All' },
                { value: 'multisig', label: 'multisig' },
                { value: 'taproot', label: 'taproot' },
              ]}
            />
            <FilterSelect
              label="Status"
              value={isConfirmed || 'all'}
              onChange={(value) =>
                handleFilterChange(
                  setIsConfirmed,
                  value === 'all' ? '' : (value as ConfirmedFilter),
                )
              }
              options={[
                { value: 'all', label: 'All' },
                { value: 'true', label: 'Confirmed' },
                { value: 'false', label: 'Unconfirmed' },
              ]}
            />
            <FilterSelect
              label="Order"
              value={order}
              onChange={(value) => handleFilterChange(setOrder, value as OrderFilter)}
              options={[
                { value: 'DESC', label: 'Newest first' },
                { value: 'ASC', label: 'Oldest first' },
              ]}
            />
          </div>
        }
      />

      {listLoading && rows.length === 0 ? <TableSkeleton /> : null}

      {listError && !listLoading ? <InlineAlert variant="error">{listError}</InlineAlert> : null}

      {!listLoading && showEmpty ? (
        <EmptyState
          title="No modules indexed"
          className="py-8"
          titleClassName="text-base font-semibold text-foreground"
        />
      ) : null}

      {!listLoading && !listError && !showEmpty && rows.length > 0 ? (
        <>
          <DataTable
            columns={[
              { key: 'mod', label: 'Module' },
              { key: 'storage', label: 'Storage' },
              { key: 'status', label: 'Status' },
              { key: 'indexed', label: 'Indexed' },
              { key: 'preview', label: 'Source preview' },
            ]}
          >
            {rows.map((row) => (
              <TableRow key={row.mod}>
                <th
                  scope="row"
                  className={`${tdClass} font-medium whitespace-nowrap text-foreground`}
                >
                  <RevLink to={`/modules/${row.mod}`} rev={row.mod} />
                </th>
                <td className={tdClass}>
                  <Badge variant="secondary" className="h-auto px-1.5 py-0.5 text-[11px]">
                    {row.storageType}
                  </Badge>
                </td>
                <td className={`${tdClass} text-xs`}>
                  <StatusCell row={row} />
                </td>
                <td className={`${tdClass} whitespace-nowrap text-xs`}>
                  {formatTime(row.timestamp)}
                </td>
                <td className={`${tdClass} max-w-xs`}>
                  <span
                    className="block truncate font-mono text-xs text-muted-foreground"
                    title={row.ept}
                  >
                    {row.ept.replace(/\s+/g, ' ').slice(0, 80)}
                    {row.ept.length > 80 ? '…' : ''}
                  </span>
                </td>
              </TableRow>
            ))}
          </DataTable>

          <Pager
            prevDisabled={!isPrevAvailable}
            nextDisabled={!isNextAvailable}
            onPrev={() => setPageNum((n) => Math.max(0, n - 1))}
            onNext={() => setPageNum((n) => n + 1)}
          />
        </>
      ) : null}
    </div>
  )
}
