import { useContext, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ComputerContext, useWalletConnected } from '@bitcoin-computer/components'
import { CreateNew } from './CreateNew'
import { ExecuteExpression } from './ExecuteExpression'
import { DeployModule } from './DeployModule'
import { FirstRunChecklist, useChecklist } from './FirstRunChecklist'
import {
  EXAMPLE_CARDS,
  ExampleBundle,
  ExampleId,
  getExampleBundle,
  parseExampleId,
  PlaygroundMode,
} from './examples'
import { PlaygroundResult, ResultPanel } from './ui'
import { PageHeader } from '../ui/PageHeader'
import { tryGet } from '../../utils'

const EMPTY_BUNDLE: ExampleBundle = { code: '', expression: '', module: '', vars: [] }

const MODES: { id: PlaygroundMode; label: string; help: string }[] = [
  {
    id: 'create',
    label: 'Create',
    help: 'Define a Contract class and construct an on-chain instance. Preview shows effect.res without broadcast.',
  },
  {
    id: 'execute',
    label: 'Execute',
    help: 'Run a JavaScript expression. Preview runs encode (fund/sign off) and shows new state.',
  },
  {
    id: 'deploy',
    label: 'Deploy',
    help: 'Publish a module (export class …). Validate checks export surface; deploy always broadcasts.',
  },
]

export function Playground() {
  const computer = useContext(ComputerContext)
  const [searchParams] = useSearchParams()
  const linkedExample = parseExampleId(searchParams.get('example'))
  const [mode, setMode] = useState<PlaygroundMode>('create')
  const [activeExample, setActiveExample] = useState<ExampleId | null>(linkedExample)
  const [result, setResult] = useState<PlaygroundResult | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)
  const checklist = useChecklist(linkedExample ? { pickedExample: true } : undefined)

  const [bundle, setBundle] = useState<ExampleBundle>(() => {
    if (!linkedExample) return EMPTY_BUNDLE
    return getExampleBundle(linkedExample, {
      publicKey: tryGet(() => computer.getPublicKey(), ''),
    })
  })

  const loggedIn = useWalletConnected()
  const chain = tryGet(() => computer.getChain(), '')
  const network = tryGet(() => computer.getNetwork(), '')

  const clearExamples = () => {
    setActiveExample(null)
    setBundle(EMPTY_BUNDLE)
    setResult(null)
  }

  const loadExamples = (id: ExampleId) => {
    setActiveExample(id)
    setResult(null)
    checklist.mark('pickedExample')
    const publicKey = tryGet(() => computer.getPublicKey(), '')
    setBundle(getExampleBundle(id, { publicKey }))
  }

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [result])

  const exampleLoaded = activeExample !== null
  const modeMeta = MODES.find((m) => m.id === mode)!

  return (
    <div className="w-full space-y-4 pb-2">
      <PageHeader
        title="Playground"
        subtitle="Create objects, run expressions, deploy modules"
        actions={
          <>
            {chain || network ? (
              <span className="inline-flex items-center rounded-full border border-gray-200 dark:border-gray-600 bg-gray-50 dark:bg-gray-800 px-2.5 py-1 text-xs font-medium text-gray-700 dark:text-gray-200">
                {[chain, network].filter(Boolean).join(' · ')}
              </span>
            ) : null}
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium ${
                loggedIn
                  ? 'bg-green-50 text-green-800 border border-green-200 dark:bg-green-950/40 dark:text-green-300 dark:border-green-900'
                  : 'bg-amber-50 text-amber-900 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900'
              }`}
            >
              {loggedIn ? 'Wallet connected' : 'Guest — connect a wallet to fund and broadcast'}
            </span>
          </>
        }
      />

      <FirstRunChecklist state={checklist.state} onDismiss={checklist.dismiss} />

      {!loggedIn ? (
        <div
          className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 text-sm text-amber-900 dark:text-amber-200"
          role="status"
        >
          You can edit and <strong className="font-semibold">Preview</strong> as a guest. Connect a
          wallet before <strong className="font-semibold">Create / Execute / Deploy</strong> to
          broadcast.
        </div>
      ) : null}

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
        <aside className="lg:col-span-3 lg:sticky lg:top-24" aria-label="Examples">
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-semibold dark:text-white">Examples</h2>
              <button
                type="button"
                onClick={clearExamples}
                className="text-xs font-medium text-gray-500 hover:text-blue-600 dark:text-gray-400 dark:hover:text-blue-400"
              >
                Clear
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-1 gap-2">
              {EXAMPLE_CARDS.map((ex) => {
                const selected = activeExample === ex.id
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => loadExamples(ex.id)}
                    className={`text-left rounded-lg border px-3 py-2.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      selected
                        ? 'border-blue-500 bg-blue-50 ring-1 ring-blue-500 dark:bg-blue-950/40 dark:border-blue-500'
                        : 'border-gray-200 bg-white hover:border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-gray-600'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold text-gray-900 dark:text-white">
                        {ex.label}
                      </span>
                      {selected ? (
                        <span className="text-[10px] font-medium text-blue-600 dark:text-blue-300">
                          ✓
                        </span>
                      ) : null}
                      <span className="text-[10px] font-medium uppercase tracking-wide rounded px-1 py-0.5 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                        {mode}
                      </span>
                    </span>
                    <span className="block mt-0.5 text-xs text-gray-500 dark:text-gray-400 leading-snug">
                      {ex.description}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 hidden lg:block">
              Badge shows the active mode. Drafts auto-save when not using an example.
            </p>
          </section>
        </aside>

        <div className="lg:col-span-9 space-y-4 min-w-0">
          <section>
            <div
              className="inline-flex flex-wrap rounded-lg border border-gray-200 dark:border-gray-700 p-0.5 bg-gray-50 dark:bg-gray-900/50"
              role="tablist"
              aria-label="Playground mode"
            >
              {MODES.map((m) => {
                const selected = mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    id={`playground-tab-${m.id}`}
                    aria-controls={`playground-panel-${m.id}`}
                    onClick={() => {
                      setMode(m.id)
                      setResult(null)
                    }}
                    className={`px-3 sm:px-4 py-1.5 text-sm font-medium rounded-md transition focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      selected
                        ? 'bg-white text-blue-700 shadow-sm dark:bg-gray-800 dark:text-blue-300'
                        : 'text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200'
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400" id="playground-mode-help">
              {modeMeta.help}
            </p>
          </section>

          <div
            role="tabpanel"
            id={`playground-panel-${mode}`}
            aria-labelledby={`playground-tab-${mode}`}
          >
            {mode === 'create' ? (
              <CreateNew
                reportResult={setResult}
                exampleCode={bundle.code}
                exampleVars={bundle.vars}
                exampleLoaded={exampleLoaded}
                onLoadCounter={() => loadExamples('counter')}
                onPreviewDone={() => checklist.mark('ranPreview')}
                onBroadcastDone={() => checklist.mark('broadcast')}
              />
            ) : null}
            {mode === 'execute' ? (
              <ExecuteExpression
                reportResult={setResult}
                exampleExpression={bundle.expression}
                exampleLoaded={exampleLoaded}
                onLoadCounter={() => loadExamples('counter')}
                onPreviewDone={() => checklist.mark('ranPreview')}
                onBroadcastDone={() => checklist.mark('broadcast')}
              />
            ) : null}
            {mode === 'deploy' ? (
              <DeployModule
                reportResult={setResult}
                exampleModule={bundle.module}
                exampleLoaded={exampleLoaded}
                onLoadCounter={() => loadExamples('counter')}
                onBroadcastDone={() => checklist.mark('broadcast')}
              />
            ) : null}
          </div>

          <div aria-live="polite" aria-atomic="true">
            <ResultPanel result={result} onDismiss={() => setResult(null)} panelRef={resultRef} />
          </div>
        </div>
      </div>
    </div>
  )
}
