import { ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { EmptyState } from '../ui/EmptyState'

export type { PlaygroundResult, PlaygroundRevData } from './types'
export { ActionBar } from './ActionBar'
export { ResultPanel } from './ResultPanel'

export function Panel({
  title,
  badge,
  actions,
  children,
  className = '',
  bodyClassName = 'p-3 sm:p-4',
}: {
  title?: string
  badge?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <Card className={`gap-0 py-0 shadow-sm ${className}`}>
      {(title || badge || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {title ? <h3 className="text-sm font-semibold text-foreground">{title}</h3> : null}
            {badge}
          </div>
          {actions ? <div className="flex flex-wrap items-center gap-1.5">{actions}</div> : null}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </Card>
  )
}

export function EditorToolbar({
  onCopy,
  onReset,
  onClear,
  canReset,
  canClear,
}: {
  onCopy: () => void
  onReset: () => void
  onClear: () => void
  canReset: boolean
  canClear: boolean
}) {
  return (
    <>
      <Button type="button" variant="outline" size="xs" onClick={onCopy} disabled={!canClear}>
        Copy
      </Button>
      <Button type="button" variant="outline" size="xs" onClick={onReset} disabled={!canReset}>
        Reset
      </Button>
      <Button type="button" variant="outline" size="xs" onClick={onClear} disabled={!canClear}>
        Clear
      </Button>
    </>
  )
}

export function TypeSelect({
  id,
  value,
  options,
  onChange,
}: {
  id?: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id} className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((opt) => (
          <SelectItem key={opt} value={opt}>
            {opt}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function SourceBadge({ exampleLoaded }: { exampleLoaded: boolean }) {
  return exampleLoaded ? (
    <Badge variant="secondary" className="h-auto px-1.5 py-0.5 text-[10px] tracking-wide uppercase">
      Example loaded
    </Badge>
  ) : (
    <Badge variant="outline" className="h-auto px-1.5 py-0.5 text-[10px] tracking-wide uppercase">
      Custom
    </Badge>
  )
}

export function RemoveRowButton({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-sm"
      onClick={onClick}
      className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
      aria-label={label}
      title="Remove"
    >
      <Trash2 />
    </Button>
  )
}

export function FieldList({
  count,
  empty,
  onAdd,
  addLabel,
  children,
}: {
  count: number
  empty: ReactNode
  onAdd: () => void
  addLabel: string
  children: ReactNode
}) {
  return (
    <>
      {count === 0 ? (
        <p className="mb-2 text-sm text-muted-foreground">{empty}</p>
      ) : (
        <div className="mb-3 space-y-2">{children}</div>
      )}
      <Button type="button" variant="outline" onClick={onAdd}>
        {addLabel}
      </Button>
    </>
  )
}

export function EmptyWorkspace({ onPickExample }: { onPickExample?: () => void }) {
  return (
    <EmptyState title="Start with an example or paste code" className="bg-muted/40 px-4 py-10">
      <p className="mx-auto mb-3 max-w-sm text-xs text-muted-foreground">
        Pick NFT, Token, Counter, or Chat from the examples, or paste a{' '}
        <code className="text-[11px]">Contract</code> class into the editor.
      </p>
      {onPickExample ? (
        <Button type="button" variant="link" onClick={onPickExample}>
          Load Counter example
        </Button>
      ) : null}
    </EmptyState>
  )
}
