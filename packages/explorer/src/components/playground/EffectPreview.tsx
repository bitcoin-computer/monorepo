import { PreSignView } from '@bitcoin-computer/components'
import { secondaryBtnClassName } from './classes'
import { Panel } from './ui'

export type EffectPreviewData = {
  /** Dry-run vs broadcast */
  kind: 'preview' | 'broadcast'
  res: unknown
  env?: Record<string, unknown>
  txId?: string
  txHexLength?: number
  note?: string
}

/**
 * Always-visible effect panel: Preview control lives in the header (desktop + mobile).
 * Body shows dry-run / broadcast result, or short empty-state guidance.
 */
export function EffectPanel({
  data,
  onPreview,
  previewDisabled,
  onDismiss,
}: {
  data: EffectPreviewData | null
  onPreview: () => void
  previewDisabled?: boolean
  onDismiss?: () => void
}) {
  const isPreview = data?.kind === 'preview'
  const hasData = Boolean(data)

  return (
    <Panel
      title={hasData ? (isPreview ? 'Preview — new state' : 'Effect — new state') : 'Effect'}
      badge={
        hasData ? (
          <span
            className={`text-[10px] font-medium uppercase tracking-wide rounded px-1.5 py-0.5 ${
              isPreview
                ? 'bg-violet-50 text-violet-800 dark:bg-violet-950/50 dark:text-violet-200'
                : 'bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300'
            }`}
          >
            {isPreview ? 'Dry-run' : 'On-chain'}
          </span>
        ) : (
          <span className="text-[10px] font-medium uppercase tracking-wide rounded px-1.5 py-0.5 bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300">
            Not run
          </span>
        )
      }
      actions={
        <div className="flex flex-wrap items-center gap-1.5 justify-end">
          <button
            type="button"
            onClick={onPreview}
            disabled={previewDisabled}
            className={`${secondaryBtnClassName} whitespace-nowrap`}
            title="Encode without broadcasting (⌘/Ctrl+Shift+Enter)"
          >
            Preview effect
          </button>
          {hasData && onDismiss ? (
            <button
              type="button"
              onClick={onDismiss}
              className="text-xs text-gray-500 hover:text-gray-800 dark:hover:text-gray-200 px-1.5 py-1"
            >
              Dismiss
            </button>
          ) : null}
        </div>
      }
    >
      {!hasData ? (
        <div className="text-sm text-gray-500 dark:text-gray-400">
          <p className="text-xs leading-relaxed">
            Run{' '}
            <strong className="font-medium text-gray-700 dark:text-gray-300">Preview effect</strong>{' '}
            to encode without broadcasting. New state from{' '}
            <code className="text-[11px]">effect.res</code> appears here.
          </p>
          <p className="text-[11px] mt-2 text-gray-400 dark:text-gray-500 hidden sm:block">
            Shortcut: ⌘/Ctrl+Shift+Enter
          </p>
        </div>
      ) : (
        <EffectBody data={data!} />
      )}
    </Panel>
  )
}

function EffectBody({ data }: { data: EffectPreviewData }) {
  const isPreview = data.kind === 'preview'

  return (
    <>
      <PreSignView effect={{ res: data.res, env: data.env }} note={data.note} />
      {data.txId ? (
        <p className="text-xs text-gray-600 dark:text-gray-400 font-mono break-all">txId {data.txId}</p>
      ) : null}
      {data.txHexLength != null ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Encoded tx ~{data.txHexLength} hex chars
          {isPreview ? ' (unsigned / unfunded if dry-run)' : ''}
        </p>
      ) : null}
    </>
  )
}
