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
    <div className="mb-4">
      <h3 className="mb-2 text-sm font-semibold text-foreground">{title}</h3>
      <ul className="space-y-2 text-sm">
        {rows.map((row, index) => (
          <li key={`${title}-${index}`} className="break-all text-foreground">
            {row.value === null ? (
              <span>{row.label}</span>
            ) : (
              <>
                <span className="font-mono">{row.value} satoshis</span>
                <span className="mx-2 text-muted-foreground">·</span>
                <span>{row.label}</span>
              </>
            )}
            {row.extra ? <span className="block text-xs text-muted-foreground">{row.extra}</span> : null}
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
      <div>
        <h2 className="text-lg font-semibold text-foreground">Review before you sign</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Nothing is signed until you press Confirm. You can decline and leave the funds where they
          are.
        </p>
      </div>
      {effect ? (
        <PreSignView effect={effect} note="Effect from the transaction builder." />
      ) : (
        <p className="text-sm text-muted-foreground">
          No state preview was attached. The inputs and outputs below are what you sign.
        </p>
      )}
      {view.partial ? (
        <p className="text-sm text-foreground">This transaction is partial.</p>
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
        <p key={note} className="text-sm text-foreground">
          {note}
        </p>
      ))}
      <Rows title="Outputs" rows={view.outputs} />
      {view.partial || view.fee === null ? null : (
        <div className="rounded-lg border border-border bg-muted px-3 py-2">
          <p className="text-sm text-foreground">
            BCDB's fee: <span className="font-mono">{view.bcdbFee ?? 0} satoshis</span>
          </p>
          <p className="text-sm text-foreground">
            Network fee: <span className="font-mono">{view.fee} satoshis</span>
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
