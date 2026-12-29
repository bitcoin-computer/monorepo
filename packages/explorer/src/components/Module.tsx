import { useContext, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Computer, ModuleRecord } from '@bitcoin-computer/lib'
import {
  Card,
  ComputerContext,
  InlineAlert,
  capitalizeFirstLetter,
  getErrorMessage,
} from '@bitcoin-computer/components'
import { formatTime } from '../utils/rpc'
import { useAsync } from '../hooks/useAsync'
import { ModuleSource } from './ModuleSource'
import { CopyButton } from './ui/CopyButton'
import { PageHeader } from './ui/PageHeader'

async function fetchModuleFromChain(
  computer: Computer,
  modSpec: string,
): Promise<ModuleRecord | null> {
  const txId = modSpec.split(':')[0]
  if (!txId) return null

  let hex: string
  try {
    hex = await computer.getRawTransaction(txId)
  } catch {
    return null
  }

  try {
    const tx = Computer.txFromHex({ hex })
    const meta = tx.onChainMetaData as { ept?: unknown; exp?: unknown } | undefined
    if (typeof meta?.ept === 'string' && meta.exp == null) {
      return { mod: modSpec, ept: meta.ept, storageType: 'multisig' }
    }
    const inputCount = Array.isArray(tx.ins) ? tx.ins.length : 0
    for (let i = 0; i < inputCount; i += 1) {
      try {
        const { body } = Computer.getInscription(hex, i)
        if (body) return { mod: modSpec, ept: body, storageType: 'taproot' }
      } catch {
        // not a BC module inscription on this input
      }
    }
  } catch {
    return null
  }

  return null
}

function ModuleMeta({ record, fromIndex }: { record: ModuleRecord; fromIndex: boolean }) {
  const txId = record.mod.split(':')[0]
  const confirmed = Boolean(record.blockHash)

  return (
    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm mb-2">
      <div>
        <dt className="text-muted-foreground">Storage</dt>
        <dd className="mt-0.5">
          <span className="inline-flex items-center rounded bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
            {record.storageType}
          </span>
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Status</dt>
        <dd className="mt-0.5 text-foreground">
          {!fromIndex ? (
            'Loaded from chain (not in module index)'
          ) : confirmed ? (
            <>
              Confirmed
              {record.blockHeight != null ? ` · Block #${record.blockHeight}` : null}
            </>
          ) : (
            'Mempool (unconfirmed)'
          )}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Block hash</dt>
        <dd className="mt-0.5 font-mono text-xs break-all text-foreground">
          {record.blockHash ? (
            <Link
              to={`/block/${record.blockHash}`}
              className="font-medium text-[var(--bc-text-link)] hover:underline"
            >
              {record.blockHash}
            </Link>
          ) : (
            '—'
          )}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Indexed at</dt>
        <dd className="mt-0.5 text-foreground">
          {fromIndex && record.timestamp != null ? formatTime(record.timestamp) : '—'}
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-muted-foreground">Transaction</dt>
        <dd className="mt-0.5 font-mono text-xs break-all">
          {txId ? (
            <Link
              to={`/transactions/${txId}`}
              className="font-medium text-[var(--bc-text-link)] hover:underline"
            >
              {txId}
            </Link>
          ) : (
            '—'
          )}
        </dd>
      </div>
    </dl>
  )
}

function ModuleExports({ exports }: { exports: Record<string, unknown> }) {
  const names = Object.getOwnPropertyNames(exports)
  if (names.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">This module has no named exports.</p>
    )
  }

  return (
    <>
      {names.map((key) => {
        const value = exports[key]
        let content: string
        try {
          content =
            value !== null &&
            value !== undefined &&
            typeof (value as { toString?: () => string }).toString === 'function'
              ? (value as { toString: () => string }).toString()
              : String(value)
        } catch {
          content = String(value)
        }
        return (
          <div key={key} className="mt-4">
            <h3 className="mb-2 text-xl font-bold text-foreground">{capitalizeFirstLetter(key)}</h3>
            <Card content={content} />
          </div>
        )
      })}
    </>
  )
}

function EvaluatedExports({ modSpec }: { modSpec: string }) {
  const computer = useContext(ComputerContext)
  const [evaluate, setEvaluate] = useState(false)
  const {
    data: exports,
    error: exportsError,
    loading,
  } = useAsync(
    async () => (await computer.load(modSpec)) as Record<string, unknown>,
    [computer, modSpec],
    evaluate,
    getErrorMessage,
  )

  return (
    <section>
      <h2 className="mb-1 text-base sm:text-lg font-semibold text-foreground">
        Exports (evaluated)
      </h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Source above is the indexed module without running it. Evaluation is opt-in (SES).
      </p>
      {!evaluate ? (
        <button
          type="button"
          onClick={() => setEvaluate(true)}
          className="rounded-md border border-input bg-background px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted"
        >
          Load exports
        </button>
      ) : null}
      {evaluate && exportsError ? (
        <InlineAlert variant="warning" className="mb-3">
          Could not evaluate exports: {exportsError}
        </InlineAlert>
      ) : null}
      {evaluate && exports ? <ModuleExports exports={exports} /> : null}
      {evaluate && loading ? (
        <p className="text-sm text-muted-foreground">Loading exports…</p>
      ) : null}
    </section>
  )
}

export function Module() {
  const computer = useContext(ComputerContext)
  const { rev: modSpec } = useParams<{ rev: string }>()

  const {
    data,
    loading,
    error: loadError,
  } = useAsync(
    async () => {
      try {
        return { record: await computer.getModule(modSpec!), fromIndex: true }
      } catch (indexErr) {
        const record = await fetchModuleFromChain(computer, modSpec!)
        if (record) return { record, fromIndex: false }
        throw indexErr
      }
    },
    [computer, modSpec],
    Boolean(modSpec),
    getErrorMessage,
  )
  const record = loading ? null : data?.record
  const fromIndex = data?.fromIndex ?? true

  if (!modSpec) {
    return (
      <div className="w-full">
        <PageHeader title="Module" subtitle="Missing module specifier." />
      </div>
    )
  }

  return (
    <div className="w-full relative space-y-4">
      <PageHeader
        eyebrow="Module"
        title="Detail"
        actions={
          <Link
            to="/modules"
            className="text-xs sm:text-sm font-medium text-[var(--bc-text-link)] hover:underline"
          >
            ← All modules
          </Link>
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-3 py-2">
        <p className="text-xs sm:text-sm font-mono text-foreground break-all flex-1 min-w-0">
          {modSpec}
        </p>
        <CopyButton text={modSpec} label="Copy" className="text-sm px-1" />
      </div>

      {loading ? (
        <div className="space-y-3">
          <div className="h-24 rounded-lg border border-border bg-muted/40 animate-pulse" />
          <div className="h-40 rounded-lg border border-border bg-muted/40 animate-pulse" />
        </div>
      ) : null}

      {loadError && !record && !loading ? (
        <InlineAlert variant="error" title="Module not found">
          <p className="mb-2">
            {loadError ||
              'It may not be indexed yet, or the node may be missing the Module table (0.27+).'}
          </p>
          <p className="text-xs opacity-90">
            <Link
              to={`/transactions/${modSpec.split(':')[0]}`}
              className="font-medium underline underline-offset-2 hover:opacity-100"
            >
              View transaction
            </Link>
          </p>
        </InlineAlert>
      ) : null}

      {record && !loading ? (
        <>
          {!fromIndex ? (
            <InlineAlert variant="info" title="Not in module index">
              Source was read from the deploy transaction. The node has no Module row for this
              specifier.
            </InlineAlert>
          ) : null}
          <section>
            <h2 className="mb-2 text-base sm:text-lg font-semibold text-foreground">
              On-chain meta
            </h2>
            <ModuleMeta record={record} fromIndex={fromIndex} />
          </section>

          <ModuleSource ept={record.ept} />

          <EvaluatedExports key={modSpec} modSpec={modSpec} />
        </>
      ) : null}
    </div>
  )
}
