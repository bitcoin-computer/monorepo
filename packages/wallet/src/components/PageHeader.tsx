import type { ReactNode } from 'react'

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[32px] leading-10 font-bold tracking-[-0.01em]">{title}</h1>
        {description ? (
          <p className="mt-2 max-w-xl text-sm leading-5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {children}
    </div>
  )
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <h2 className="text-2xl leading-8 font-bold tracking-[-0.01em]">{title}</h2>
      {action}
    </div>
  )
}
