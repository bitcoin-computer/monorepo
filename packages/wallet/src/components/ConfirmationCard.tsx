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

export function ConfirmationCard({
  effect,
  view,
  onConfirm,
  onDecline,
  busy,
}: {
  effect?: EffectView
  view: TxView
  onConfirm: () => void
  onDecline: () => void
  busy?: boolean
}) {
  const notes = view.inputs.flatMap((input, index) => {
    if (input.placeholder) return []
    const note = sighashNote(input.sighashType, index)
    return note ? [note] : []
  })
  return (
    <section data-testid="confirmation-card" className="space-y-4" aria-label="Confirm transaction">
      {effect ? (
        <PreSignView effect={effect} note="Effect from the transaction builder." />
      ) : (
        <p className="text-sm text-gray-500">
          No state preview was attached. The inputs and outputs below are what you sign.
        </p>
      )}
      {view.partial ? (
        <p className="text-sm dark:text-white">This transaction is partial.</p>
      ) : null}
      <Rows
        title="Inputs"
        rows={view.inputs.map((input) => ({
          value: input.placeholder ? null : input.value,
          label: input.label,
          extra: input.placeholder ? 'Not signed by this wallet' : `${input.txid}:${input.vout}`,
        }))}
      />
      {notes.map((note) => (
        <p key={note} className="text-sm dark:text-white">
          {note}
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
