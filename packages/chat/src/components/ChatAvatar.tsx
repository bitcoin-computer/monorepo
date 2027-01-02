import { avatarColor } from '@/lib/chat-display'
import { cn } from '@/lib/utils'

const sizes = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
}

export function ChatAvatar({
  label,
  seed,
  size = 'md',
  title,
}: {
  label: string
  seed?: string
  size?: 'sm' | 'md'
  title?: string
}) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full font-semibold text-primary-foreground',
        sizes[size],
      )}
      style={{ backgroundColor: seed ? avatarColor(seed) : 'var(--primary)' }}
      title={title}
      aria-hidden
    >
      {label}
    </div>
  )
}
