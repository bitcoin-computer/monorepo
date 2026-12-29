import { PreSignView, type EffectView } from '@bitcoin-computer/components'
import type { TxView } from '../provider/decode'
import { sighashNote } from '../provider/sign'

function Rows({
  title,
  rows,
}: {
  title: string
  rows: { value: number | null; label: string; extra?: string }[]
}) {
  return (
    <div className="mb-4">
      <h3 className="text-sm font-semibold mb-2 dark:text-white">{title}</h3>
      <ul className="text-sm space-y-2">
        {rows.map((row, index) => (
          <li key={`${title}-${index}`} className="break-all text-gray-800 dark:text-gray-100">
            {row.value === null ? (
              <span>{row.label}</span>
            ) : (
              <>
                <span className="font-mono">{row.value} satoshis</span>
                <span className="mx-2 text-gray-400">·</span>
                <span>{row.label}</span>
              </>
            )}
            {row.extra ? <span className="block text-xs text-gray-500">{row.extra}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

function PayloadBlock({ title, text, testId }: { title: string; text: string; testId: string }) {
  return (
    <div>
      <h3 className="text-sm font-semibold mb-2 dark:text-white">{title}</h3>
      <pre
        data-testid={testId}
        className="text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-auto max-h-40 whitespace-pre-wrap break-words"
      >
        {text}
      </pre>
    </div>
  )
}

export function ConfirmationCard({
  effect,
  view,
  note,
  onConfirm,
  onDecline,
  busy,
}: {
  effect?: EffectView
  view: TxView
  note?: string
  onConfirm: () => void
  onDecline: () => void
  busy?: boolean
}) {
  const notes = view.inputs.flatMap((input, index) => {
    if (input.placeholder) return []
    const sighash = sighashNote(input.sighashType, index)
    return sighash ? [sighash] : []
  })
  const status =
    note ??
    (effect
      ? 'Effect from the transaction builder.'
      : 'No state preview was attached. The inputs and outputs below are what you sign.')
  const bitcoin = view.bitcoin
  return (
    <section data-testid="confirmation-card" className="space-y-4" aria-label="Confirm transaction">
      <p data-testid="confirmation-note" className="text-sm text-gray-500 dark:text-gray-400">
        {status}
      </p>
      {bitcoin?.exp ? <PayloadBlock title="Expression" text={bitcoin.exp} testId="bc-expression" /> : null}
      {bitcoin?.mod ? (
        <p className="text-sm break-all dark:text-white">
          Module <span className="font-mono">{bitcoin.mod}</span>
        </p>
      ) : null}
      {bitcoin?.moduleSource ? (
        <PayloadBlock title="Module source" text={bitcoin.moduleSource} testId="bc-module" />
      ) : null}
      {effect ? <PreSignView effect={effect} /> : null}
      {view.partial ? (
        <p className="text-sm dark:text-white">This transaction is partial.</p>
      ) : null}
      <Rows
        title="Inputs"
        rows={view.inputs.map((input) => ({
          value: input.placeholder ? null : input.value,
          label: input.label,
          extra: input.placeholder
            ? 'Not signed by this wallet'
            : `${input.owners && input.owners.length > 0 ? `Owners ${input.owners.join(', ')} · ` : ''}${input.txid}:${input.vout}`,
        }))}
      />
      {notes.map((sighash) => (
        <p key={sighash} className="text-sm dark:text-white">
          {sighash}
        </p>
      ))}
      <Rows title="Outputs" rows={view.outputs} />
      {view.partial || view.fee === null ? null : (
        <>
          <p className="text-sm dark:text-white">
            BCDB's fee: <span className="font-mono">{view.bcdbFee ?? 0} satoshis</span>
          </p>
          <p className="text-sm dark:text-white">
            Network fee:{' '}
            <span className="font-mono">{view.fee} satoshis</span>
          </p>
        </>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          className="flex-1 text-white bg-blue-700 hover:bg-blue-800 font-medium rounded-lg text-sm px-5 py-2.5 disabled:opacity-50"
          onClick={onConfirm}
          disabled={busy}
        >
          Confirm
        </button>
        <button
          type="button"
          className="flex-1 text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5"
          onClick={onDecline}
          disabled={busy}
        >
          Decline
        </button>
      </div>
    </section>
  )
}
