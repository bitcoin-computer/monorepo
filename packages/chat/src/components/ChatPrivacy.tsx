import type { ReactNode } from 'react'
import { Lock } from 'lucide-react'

import { cn } from '@/lib/utils'

export type ChatVisibility = 'private' | 'public'

/** Lock derived from `_readers`. The chat does not store a second privacy flag. */
export function PrivateChatMark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex shrink-0 text-muted-foreground', className)} title="Private">
      <Lock className="size-3.5" aria-hidden />
      <span className="sr-only">Private</span>
    </span>
  )
}

export function ChatVisibilityField({
  value,
  onChange,
  name = 'chat-visibility',
}: {
  value: ChatVisibility
  onChange: (value: ChatVisibility) => void
  name?: string
}) {
  const hintId = `${name}-hint`
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium text-foreground">Visibility</legend>
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Visibility">
        <VisibilityOption
          name={name}
          value="private"
          selected={value}
          onChange={onChange}
          hintId={hintId}
        >
          <Lock className="size-3.5" aria-hidden />
          Private
        </VisibilityOption>
        <VisibilityOption
          name={name}
          value="public"
          selected={value}
          onChange={onChange}
          hintId={hintId}
        >
          Public
        </VisibilityOption>
      </div>
      <p id={hintId} className="text-xs text-muted-foreground">
        {value === 'private'
          ? 'Only you can read this chat until you invite someone.'
          : 'Anyone who knows the revision can read this chat.'}
      </p>
    </fieldset>
  )
}

function VisibilityOption({
  name,
  value,
  selected,
  onChange,
  hintId,
  children,
}: {
  name: string
  value: ChatVisibility
  selected: ChatVisibility
  onChange: (value: ChatVisibility) => void
  hintId: string
  children: ReactNode
}) {
  const checked = selected === value
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium',
        'focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2',
        checked
          ? 'border-primary bg-primary/10 text-foreground'
          : 'border-border bg-background text-muted-foreground hover:bg-accent',
      )}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={() => onChange(value)}
        className="sr-only"
        aria-describedby={hintId}
      />
      {children}
    </label>
  )
}
