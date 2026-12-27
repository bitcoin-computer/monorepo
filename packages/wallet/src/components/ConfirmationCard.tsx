import { PreSignView, type EffectView } from '@bitcoin-computer/components'
import type { TxView } from '../provider/decode'
import { sighashNote } from '../provider/sign'
import { Button } from '@/components/ui/button'

function Rows({
  title,
  rows,
}: {
  title: string
  rows: { value: number | null; label: string; extra?: string }[]
}) {
  return (
    <div className="py-1">
      <h3 className="bc-kicker">{title}</h3>
      <ul className="mt-3 space-y-3 text-sm leading-5">
        {rows.map((row, index) => (
          <li key={`${title}-${index}`} className="break-all text-foreground">
            {row.value === null ? (
              <span>{row.label}</span>
            ) : (
              <>
                <span className="bc-mono tabular-nums">{row.value} satoshis</span>
                <span className="mx-2 text-muted-foreground">·</span>
                <span>{row.label}</span>
              </>
            )}
            {row.extra ? <span className="bc-mono-sm mt-0.5 block text-muted-foreground">{row.extra}</span> : null}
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
    <section data-testid="confirmation-card" className="space-y-5" aria-label="Confirm transaction">
      <div>
        <h2 className="text-xl leading-7 font-bold tracking-[-0.01em]">Review before you sign</h2>
        <p className="mt-2 text-sm leading-5 text-muted-foreground">
          Nothing is signed until you press Confirm. You can decline and leave the funds where they
          are.
        </p>
      </div>
      {effect ? (
        <div className="bc-inset p-3 sm:p-4">
          <PreSignView effect={effect} note="Effect from the transaction builder." />
        </div>
      ) : (
        <p className="bc-banner bc-banner-info">
          No state preview was attached. The inputs and outputs below are what you sign.
        </p>
      )}
      {view.partial ? <p className="bc-banner bc-banner-warning">This transaction is partial.</p> : null}
      <Rows
        title="Inputs"
        rows={view.inputs.map((input) => ({
          value: input.placeholder ? null : input.value,
          label: input.label,
          extra: input.placeholder ? 'Not signed by this wallet' : `${input.txid}:${input.vout}`,
        }))}
      />
      {notes.map((note) => (
        <p key={note} className="bc-banner bc-banner-info">
          {note}
        </p>
      ))}
      <Rows title="Outputs" rows={view.outputs} />
      {view.partial || view.fee === null ? null : (
        <div className="bc-inset px-4 py-3">
          <p className="text-sm leading-5 text-foreground">
            BCDB's fee: <span className="bc-mono">{view.bcdbFee ?? 0} satoshis</span>
          </p>
          <p className="mt-1 text-sm leading-5 text-foreground">
            Network fee: <span className="bc-mono">{view.fee} satoshis</span>
          </p>
        </div>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Button type="button" variant="outline" className="flex-1" onClick={onDecline} disabled={busy}>Decline</Button>
        <Button type="button" className="flex-1" onClick={onConfirm} disabled={busy}>Confirm</Button>
      </div>
    </section>
  )
}
