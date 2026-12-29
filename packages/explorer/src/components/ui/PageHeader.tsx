import { ReactNode } from 'react'
import { Card } from '@/components/ui/card'

/**
 * Consistent page title strip used across explorer views.
 */
export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  monoTitle,
}: {
  eyebrow?: string
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  /** Use monospace for long hashes/addresses as the title */
  monoTitle?: boolean
}) {
  return (
    <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1">
        {eyebrow ? (
          <p className="mb-0.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {eyebrow}
          </p>
        ) : null}
        <h1
          className={`text-xl leading-snug font-semibold text-foreground sm:text-2xl ${
            monoTitle ? 'font-mono break-all' : ''
          }`}
        >
          {title}
        </h1>
        {subtitle ? <div className="mt-1 text-sm text-muted-foreground">{subtitle}</div> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  )
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-2 text-base font-semibold text-foreground sm:text-lg">{children}</h2>
}

export function StatCard({
  label,
  children,
  className = '',
}: {
  label: string
  children: ReactNode
  className?: string
}) {
  return (
    <Card size="sm" className={`gap-0.5 shadow-sm ${className}`}>
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{label}</p>
      <div className="text-sm font-semibold text-foreground tabular-nums sm:text-base">{children}</div>
    </Card>
  )
}
