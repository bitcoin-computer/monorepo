import { useState } from 'react'
import { Check, Clipboard } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function CopyButton({
  text,
  label = 'Copy',
  className = '',
  icon = false,
}: {
  text: string
  label?: string
  className?: string
  icon?: boolean
}) {
  const [copied, setCopied] = useState(false)

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }

  if (icon) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        onClick={handleCopy}
        className={`shrink-0 ${className}`}
        aria-label={copied ? 'Copied' : label}
        title={copied ? 'Copied' : label}
      >
        {copied ? <Check className="text-[var(--bc-success-500)]" /> : <Clipboard />}
      </Button>
    )
  }

  return (
    <Button
      type="button"
      variant="link"
      size="sm"
      onClick={handleCopy}
      className={`h-auto shrink-0 px-0 ${className}`}
      aria-label={copied ? 'Copied' : label}
      title={copied ? 'Copied' : label}
    >
      {copied ? 'Copied' : label}
    </Button>
  )
}
