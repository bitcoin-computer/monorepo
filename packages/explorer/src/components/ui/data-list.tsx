import { ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow as Row,
} from '@/components/ui/table'

export type TableColumn = {
  key: string
  label: string
  className?: string
}

export const tdClass = 'px-3 py-2 whitespace-normal'

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="h-11 animate-pulse border-b border-border bg-muted/40 last:border-0" />
      ))}
    </div>
  )
}

export function TableRow({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return <Row className={`bg-card ${className}`}>{children}</Row>
}

export function DataTable({
  columns,
  children,
  empty,
}: {
  columns: TableColumn[]
  children: ReactNode
  empty?: ReactNode
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <Table>
        <TableHeader className="bg-muted text-xs uppercase text-muted-foreground">
          <Row className="hover:bg-transparent">
            {columns.map((col) => (
              <TableHead key={col.key} className={`px-3 ${col.className ?? ''}`}>
                {col.label}
              </TableHead>
            ))}
          </Row>
        </TableHeader>
        <TableBody>
          {children}
          {empty ? (
            <TableRow>
              <TableCell colSpan={columns.length} className="px-3 py-6 text-center text-sm text-muted-foreground">
                {empty}
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </div>
  )
}

export function Pager({
  onPrev,
  onNext,
  prevDisabled,
  nextDisabled,
  prevLabel = 'Previous',
  nextLabel = 'Next',
  info,
}: {
  onPrev: () => void
  onNext: () => void
  prevDisabled?: boolean
  nextDisabled?: boolean
  prevLabel?: string
  nextLabel?: string
  info?: ReactNode
}) {
  return (
    <nav className="flex items-center justify-between" aria-label="Pagination">
      {info ? <p className="text-xs text-muted-foreground">{info}</p> : <span />}
      <div className="inline-flex">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={prevDisabled}
          onClick={onPrev}
          className="rounded-r-none"
        >
          {prevLabel}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={nextDisabled}
          onClick={onNext}
          className="-ml-px rounded-l-none"
        >
          {nextLabel}
        </Button>
      </div>
    </nav>
  )
}
