import { CopyButton } from './ui/CopyButton'

/**
 * Read-only monospace panel for indexed module source (`ept`).
 */
export function ModuleSource({ ept }: { ept: string }) {
  const lineCount = ept.length === 0 ? 0 : ept.split('\n').length

  return (
    <section className="w-full">
      <div className="flex items-center justify-between mb-1.5 gap-2">
        <div className="flex items-baseline gap-2 min-w-0">
          <h2 className="text-base sm:text-lg font-semibold text-foreground">Source</h2>
          <span className="text-xs text-muted-foreground shrink-0">
            {lineCount} {lineCount === 1 ? 'line' : 'lines'}
          </span>
        </div>
        <CopyButton text={ept} label="Copy" />
      </div>
      <div className="block max-h-[60vh] overflow-auto rounded-lg border border-border bg-card">
        <pre className="p-3 text-xs font-mono whitespace-pre text-foreground leading-relaxed">
          {ept}
        </pre>
      </div>
    </section>
  )
}
