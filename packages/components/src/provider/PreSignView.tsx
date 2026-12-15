export type PreSignEffect = {
  res?: unknown
  env?: unknown
}

function jsonReplacer(_key: string, item: unknown): unknown {
  return typeof item === 'bigint' ? item.toString() : item
}

export function formatEffect(value: unknown): string {
  try {
    const text = JSON.stringify(value, jsonReplacer, 2)
    return text ?? 'undefined'
  } catch {
    return String(value)
  }
}

/** A structured-clone copy. postMessage cannot send a smart object or a bigint. */
export function plainJson(value: unknown): unknown {
  const text = JSON.stringify(value, jsonReplacer)
  if (text === undefined) return undefined
  return JSON.parse(text) as unknown
}

/**
 * The app's pre-sign view of encode's effect. Revisions inside the effect
 * belong to the unsigned transaction. After signing, use the signed tx's outRevs.
 */
export function PreSignView({ effect, note }: { effect: PreSignEffect; note?: string }) {
  return (
    <section data-testid="pre-sign-effect" aria-label="Transaction effect">
      {note ? (
        <p className="text-xs text-gray-500 dark:text-gray-400 mb-2 [overflow-wrap:anywhere]">
          {note}
        </p>
      ) : null}
      <div className="space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
            effect.res
          </p>
          <pre className="text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-x-auto max-h-56 whitespace-pre-wrap break-words">
            {formatEffect(effect.res)}
          </pre>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1">
            effect.env
          </p>
          <pre className="text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-x-auto max-h-40 whitespace-pre-wrap break-words">
            {formatEffect(effect.env)}
          </pre>
        </div>
      </div>
      <p className="text-[11px] mt-2 text-gray-400 dark:text-gray-500">
        These revisions are from the unsigned transaction. The chain records the signed
        transaction.
      </p>
    </section>
  )
}
