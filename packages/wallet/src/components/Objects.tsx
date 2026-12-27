import { ComputerContext, bigIntToStr, explainNodeError } from '@bitcoin-computer/components'
import type { Computer, TXORecord } from '@bitcoin-computer/lib'
import { useCallback, useContext, useEffect, useState } from 'react'
import { explorerURL } from '../config'
import { Button } from '@/components/ui/button'
import { CopyButton } from './CopyButton'
import { chainName, shortenMiddle } from './format'
import { PageHeader } from './PageHeader'

const PAGE = 12

type Field = { key: string; value: string }

function preview(value: unknown): string {
  if (value == null) return '—'
  if (typeof value === 'bigint') return value.toString()
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    const text = String(value)
    return text.length > 80 ? `${text.slice(0, 77)}…` : text
  }
  try {
    const text = JSON.stringify(value)
    return text.length > 80 ? `${text.slice(0, 77)}…` : text
  } catch {
    return '…'
  }
}

/** Own data only. Skips methods, getters, and private fields. */
function ownFields(value: unknown): Field[] {
  if (value == null || typeof value !== 'object') return []
  const rows: Field[] = []
  for (const key of Object.keys(value)) {
    if (key.startsWith('_')) continue
    const desc = Object.getOwnPropertyDescriptor(value, key)
    if (!desc || desc.get || typeof desc.value === 'function') continue
    rows.push({ key, value: preview(desc.value) })
    if (rows.length >= 6) break
  }
  return rows
}

function classNameOf(value: unknown): string | undefined {
  if (value == null || typeof value !== 'object') return undefined
  try {
    const name = Object.getPrototypeOf(value)?.constructor?.name
    if (typeof name !== 'string' || name.length <= 2) return undefined
    if (name === 'Object' || name === 'Function' || name === 'Contract') return undefined
    return name
  } catch {
    return undefined
  }
}

function explorerObject(rev: string): string | null {
  if (!explorerURL) return null
  return `${explorerURL.replace(/\/$/, '')}/objects/${rev}`
}

export function Objects() {
  const computer = useContext(ComputerContext)
  const [page, setPage] = useState(0)
  const [rows, setRows] = useState<TXORecord[] | null>(null)
  const [hasNext, setHasNext] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const chain = computer.getChain()
  const playground = explorerURL ? `${explorerURL.replace(/\/$/, '')}/playground` : ''

  const load = useCallback(async () => {
    try {
      const result = await computer.getOUTXOs({
        publicKey: computer.getPublicKey(),
        isObject: true,
        verbosity: 1,
        limit: PAGE + 1,
        offset: page * PAGE,
        order: 'DESC',
      })
      setHasNext(result.length > PAGE)
      setRows(result.slice(0, PAGE))
      setError(null)
    } catch (caught) {
      setError(explainNodeError(caught) || 'Could not load smart objects.')
      setRows([])
      setHasNext(false)
    }
  }, [computer, page])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <>
      <PageHeader
        title="Smart objects"
        description={`Application state you own on ${chainName(chain)}.`}
      />
      <div className="bc-panel mb-6 p-4 text-sm leading-5 text-muted-foreground sm:p-5">
        <p>
          A smart object is a piece of application state stored on {chainName(chain)}. This wallet
          holds it. To create or update one, open an app. The app asks this wallet to sign, and the
          confirmation shows the new values before anything is signed.
        </p>
        {playground ? (
          <p className="mt-3">
            <a href={playground} className="bc-inline-link" target="_blank" rel="noreferrer">
              Open the playground
            </a>
          </p>
        ) : null}
      </div>

      {error ? (
        <p className="bc-alert mb-4" role="alert">
          {error}
        </p>
      ) : null}

      {rows === null && !error ? (
        <div aria-busy="true">
          <span className="sr-only">Loading smart objects</span>
          <ul className="space-y-3">
            {[0, 1, 2].map((item) => (
              <li key={item} className="bc-panel p-4">
                <span className="bc-skeleton h-4 w-32" />
                <span className="bc-skeleton mt-3 h-3 w-48" />
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {rows && rows.length === 0 && !error ? <p className="bc-empty">No smart objects yet.</p> : null}

      {rows && rows.length > 0 ? (
        <ul className="space-y-3">
          {rows.map((record) => (
            <ObjectRow key={record.rev} record={record} computer={computer} chain={chain} />
          ))}
        </ul>
      ) : null}

      {rows && (page > 0 || hasNext) ? (
        <div className="mt-6 flex justify-between gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={page === 0}
            onClick={() => setPage((n) => Math.max(0, n - 1))}
          >
            Previous
          </Button>
          <Button type="button" variant="outline" disabled={!hasNext} onClick={() => setPage((n) => n + 1)}>
            Next
          </Button>
        </div>
      ) : null}
    </>
  )
}

function ObjectRow({
  record,
  computer,
  chain,
}: {
  record: TXORecord
  computer: Computer
  chain: string
}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [title, setTitle] = useState('Smart object')
  const [fields, setFields] = useState<Field[] | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const external = explorerObject(record.rev)
  const confirmed = record.blockHeight != null

  useEffect(() => {
    if (!open || fields !== null || note !== null) return
    let live = true
    setLoading(true)
    computer
      .sync(record.rev)
      .then((synced) => {
        if (!live) return
        const name = classNameOf(synced)
        if (name) setTitle(name)
        setFields(ownFields(synced))
        setLoading(false)
      })
      .catch((caught: unknown) => {
        if (!live) return
        setNote(
          explainNodeError(caught) ||
            'This object could not be read. It may be private to another wallet.',
        )
        setLoading(false)
      })
    return () => {
      live = false
    }
  }, [open, computer, record.rev, fields, note])

  return (
    <li className="bc-panel p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-base leading-6 font-bold text-[var(--bc-text-heading)]">{title}</p>
          <p className="bc-mono-sm mt-1 break-all text-muted-foreground" title={record.rev}>
            {shortenMiddle(record.rev, 10, 8)}
          </p>
        </div>
        <div className="text-right">
          <p className="text-sm leading-5 tabular-nums text-foreground">
            {bigIntToStr(record.satoshis)} {chain}
          </p>
          <p
            className={`mt-1 flex items-center justify-end gap-1.5 text-xs leading-4 ${confirmed ? 'text-[var(--bc-status-success-text)]' : 'text-[var(--bc-status-warning-text)]'}`}
          >
            <span
              className={`size-1.5 rounded-full ${confirmed ? 'bg-[var(--bc-success-500)]' : 'bg-[var(--bc-warning-500)]'}`}
              aria-hidden="true"
            />
            {confirmed ? `Confirmed at #${record.blockHeight}` : 'In the mempool'}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen((value) => !value)}>
          {open ? 'Hide state' : 'Show state'}
        </Button>
        <CopyButton value={record.rev} label="Copy id" />
        {external ? (
          <Button asChild variant="outline" size="sm">
            <a href={external} target="_blank" rel="noreferrer">
              Open in explorer
            </a>
          </Button>
        ) : null}
      </div>
      {open ? (
        <div className="mt-4 border-t border-border pt-4">
          {loading ? (
            <div aria-busy="true">
              <span className="sr-only">Reading this object…</span>
              <span className="bc-skeleton h-4 w-40" />
              <span className="bc-skeleton mt-3 h-4 w-56" />
            </div>
          ) : null}
          {note ? <p className="text-sm leading-5 text-muted-foreground">{note}</p> : null}
          {fields && fields.length === 0 ? (
            <p className="text-sm leading-5 text-muted-foreground">This object has no public fields.</p>
          ) : null}
          {fields && fields.length > 0 ? (
            <dl className="divide-y divide-border">
              {fields.map((field) => (
                <div key={field.key} className="grid gap-1 py-2.5">
                  <dt className="bc-kicker">{field.key}</dt>
                  <dd className="bc-mono break-all text-foreground">{field.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <p className="mt-3 text-sm leading-5 text-muted-foreground">
            To change this object, open it in an app
            {external ? ' or the explorer' : ''}. You confirm the new state in this wallet before it
            is signed.
          </p>
        </div>
      ) : null}
    </li>
  )
}
