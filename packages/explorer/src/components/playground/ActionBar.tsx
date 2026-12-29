import { ReactNode } from 'react'
import { useWalletSession } from '@bitcoin-computer/components'
import { Button } from '@/components/ui/button'

function PrimaryButton({
  children,
  onClick,
  disabled,
  type = 'button',
  className = '',
  title,
}: {
  children: ReactNode
  onClick?: () => void
  disabled?: boolean
  type?: 'button' | 'submit'
  className?: string
  title?: string
}) {
  return (
    <Button type={type} onClick={onClick} disabled={disabled} title={title} className={className}>
      {children}
    </Button>
  )
}

function ActionControls({
  primaryLabel,
  onPrimary,
  primaryDisabled,
  loggedIn,
  onPreview,
  previewDisabled,
  previewLabel,
  compact,
}: {
  primaryLabel: string
  onPrimary: () => void
  primaryDisabled?: boolean
  loggedIn: boolean
  onPreview?: () => void
  previewDisabled?: boolean
  previewLabel: string
  compact?: boolean
}) {
  const session = useWalletSession()
  const shownPreviewLabel = compact && previewLabel === 'Preview effect' ? 'Preview' : previewLabel

  return (
    <>
      {onPreview ? (
        <Button
          type="button"
          variant="outline"
          onClick={onPreview}
          disabled={previewDisabled}
          className={compact ? 'shrink-0' : ''}
          title={compact ? undefined : 'Encode without broadcasting (⌘/Ctrl+Shift+Enter)'}
        >
          {shownPreviewLabel}
        </Button>
      ) : null}
      <PrimaryButton
        onClick={onPrimary}
        disabled={primaryDisabled || !loggedIn}
        title={compact ? undefined : 'Broadcast (⌘/Ctrl+Enter)'}
        className={compact ? 'flex-1' : ''}
      >
        {primaryLabel}
      </PrimaryButton>
      {!loggedIn ? (
        <Button
          type="button"
          variant="link"
          className={compact ? 'shrink-0' : ''}
          onClick={() => void session?.connect()}
        >
          Connect wallet
        </Button>
      ) : null}
    </>
  )
}

export function ActionBar({
  primaryLabel,
  onPrimary,
  primaryDisabled,
  loggedIn,
  onPreview,
  previewDisabled,
  previewLabel = 'Preview',
}: {
  primaryLabel: string
  onPrimary: () => void
  primaryDisabled?: boolean
  loggedIn: boolean
  /** Optional secondary action (e.g. Validate on Deploy). Effect preview lives on EffectPanel. */
  onPreview?: () => void
  previewDisabled?: boolean
  previewLabel?: string
}) {
  const controls = {
    primaryLabel,
    onPrimary,
    primaryDisabled,
    loggedIn,
    onPreview,
    previewDisabled,
    previewLabel,
  }

  return (
    <>
      <div className="hidden flex-wrap items-center gap-3 sm:flex">
        <ActionControls {...controls} />
        <span className="hidden text-[11px] text-muted-foreground md:inline">
          {onPreview ? '⌘/Ctrl+Enter run · ⌘/Ctrl+Shift+Enter preview' : '⌘/Ctrl+Enter broadcast'}
        </span>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:hidden">
        <div className="mx-auto flex max-w-screen-xl items-center gap-2">
          <ActionControls {...controls} compact />
        </div>
      </div>
      <div className="h-16 sm:hidden" aria-hidden />
    </>
  )
}
