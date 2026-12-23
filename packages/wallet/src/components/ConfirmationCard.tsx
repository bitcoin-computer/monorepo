import { useEffect, useRef, useState, type RefObject } from 'react'
import { PreSignView, type EffectView } from '@bitcoin-computer/components'
import type { TxView } from '../provider/decode'
import { sighashNote } from '../provider/sign'

/** How long the card must stay fully visible before Confirm arms. */
const VISIBLE_SETTLE_MS = 100

type VisibilityEntry = IntersectionObserverEntry & { isVisible?: boolean }
type VisibilityObserver = IntersectionObserver & { trackVisibility?: boolean }
type ObserverOptions = IntersectionObserverInit & { trackVisibility?: boolean; delay?: number }

function hiddenByStyle(element: HTMLElement): boolean {
  let current: HTMLElement | null = element
  while (current) {
    const style = getComputedStyle(current)
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.visibility === 'collapse'
    ) {
      return true
    }
    const opacity = Number.parseFloat(style.opacity)
    if (Number.isFinite(opacity) && opacity <= 0) return true
    current = current.parentElement
  }
  return false
}

function hitIsCard(element: HTMLElement, x: number, y: number): boolean {
  const hit = document.elementFromPoint(x, y)
  return hit !== null && (hit === element || element.contains(hit))
}

/** Style, viewport, and hit-test check used when trackVisibility is unavailable, and again on click. */
function fallbackVisible(element: HTMLElement): boolean {
  if (hiddenByStyle(element)) return false
  const rect = element.getBoundingClientRect()
  if (rect.width < 1 || rect.height < 1) return false
  if (
    rect.top < -1 ||
    rect.left < -1 ||
    rect.bottom > window.innerHeight + 1 ||
    rect.right > window.innerWidth + 1
  ) {
    return false
  }
  const inset = Math.min(2, rect.width / 4, rect.height / 4)
  const points = [
    [rect.left + rect.width / 2, rect.top + rect.height / 2],
    [rect.left + inset, rect.top + inset],
    [rect.right - inset, rect.top + inset],
    [rect.left + inset, rect.bottom - inset],
    [rect.right - inset, rect.bottom - inset],
  ]
  return points.every(([x, y]) => hitIsCard(element, x, y))
}

function entryClear(
  entry: VisibilityEntry | null,
  element: HTMLElement,
  tracked: boolean,
): boolean {
  if (!entry?.isIntersecting || entry.intersectionRatio < 1) return false
  if (tracked) return entry.isVisible === true
  return fallbackVisible(element)
}

function useConfirmReady(ref: RefObject<HTMLElement | null>): {
  ready: boolean
  allow: () => boolean
} {
  const [ready, setReady] = useState(false)
  const armed = useRef(false)

  useEffect(() => {
    const node = ref.current
    if (!node || typeof IntersectionObserver !== 'function') return undefined

    let tracked = false
    let entry: VisibilityEntry | null = null
    let settle: ReturnType<typeof setTimeout> | undefined

    const publish = (next: boolean) => {
      if (armed.current === next) return
      armed.current = next
      setReady(next)
    }

    const apply = () => {
      if (!entryClear(entry, node, tracked)) {
        if (settle) clearTimeout(settle)
        settle = undefined
        publish(false)
        return
      }
      if (armed.current || settle) return
      settle = setTimeout(() => {
        settle = undefined
        publish(entryClear(entry, node, tracked))
      }, VISIBLE_SETTLE_MS)
    }

    const onEntries: IntersectionObserverCallback = (entries) => {
      entry = (entries[entries.length - 1] as VisibilityEntry | undefined) ?? null
      apply()
    }

    let observer: IntersectionObserver
    try {
      const trial = new IntersectionObserver(onEntries, {
        threshold: 1,
        trackVisibility: true,
        delay: 100,
      } as ObserverOptions) as VisibilityObserver
      if (trial.trackVisibility === true) {
        tracked = true
        observer = trial
      } else {
        trial.disconnect()
        observer = new IntersectionObserver(onEntries, { threshold: 1 })
      }
    } catch {
      observer = new IntersectionObserver(onEntries, { threshold: 1 })
    }

    observer.observe(node)
    const poll = tracked ? undefined : window.setInterval(apply, VISIBLE_SETTLE_MS)

    return () => {
      observer.disconnect()
      if (settle) clearTimeout(settle)
      if (poll) window.clearInterval(poll)
      armed.current = false
    }
  }, [ref])

  const allow = () => {
    const node = ref.current
    if (!armed.current || !node || !fallbackVisible(node)) {
      if (armed.current) {
        armed.current = false
        setReady(false)
      }
      return false
    }
    return true
  }

  return { ready, allow }
}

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
  const cardRef = useRef<HTMLElement>(null)
  const { ready, allow } = useConfirmReady(cardRef)
  const notes = view.inputs.flatMap((input, index) => {
    if (input.placeholder) return []
    const note = sighashNote(input.sighashType, index)
    return note ? [note] : []
  })
  return (
    <section
      ref={cardRef}
      data-testid="confirmation-card"
      className="flex min-h-[16rem] flex-1 flex-col overflow-hidden"
      aria-label="Confirm transaction"
    >
      <div data-testid="confirmation-card-body" className="min-h-0 flex-1 space-y-4 overflow-y-auto">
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
      </div>
      <div className="flex shrink-0 gap-2 pt-4">
        <button
          type="button"
          className="flex-1 text-white bg-blue-700 hover:bg-blue-800 font-medium rounded-lg text-sm px-5 py-2.5 disabled:opacity-50"
          onClick={() => {
            if (busy || !allow()) return
            onConfirm()
          }}
          disabled={busy || !ready}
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
