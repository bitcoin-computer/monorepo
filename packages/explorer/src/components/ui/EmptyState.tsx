import { ReactNode } from 'react'

export function EmptyState({
  title,
  children,
  className = 'p-6',
  titleClassName = 'mb-1 text-sm font-semibold text-foreground',
}: {
  title: ReactNode
  children?: ReactNode
  className?: string
  titleClassName?: string
}) {
  return (
    <div className={`rounded-lg border border-dashed border-input text-center ${className}`}>
      <p className={titleClassName}>{title}</p>
      {children}
    </div>
  )
}
