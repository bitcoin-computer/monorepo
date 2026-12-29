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
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
              <Badge variant="outline" className="h-auto rounded-full px-2.5 py-1">
                {[chain, network].filter(Boolean).join(' · ')}
              </Badge>
            ) : null}
            <Badge
              variant="outline"
              className={`h-auto rounded-full px-2.5 py-1 ${
                loggedIn
                  ? 'border-[var(--bc-success-100)] bg-[var(--bc-status-success-bg)] text-[var(--bc-status-success-text)]'
                  : 'border-[var(--bc-warning-100)] bg-[var(--bc-status-warning-bg)] text-[var(--bc-status-warning-text)]'
              }`}
            >
              {loggedIn ? 'Wallet connected' : 'Guest — connect a wallet to fund and broadcast'}
            </Badge>
          </>
        }
      />

      <FirstRunChecklist state={checklist.state} onDismiss={checklist.dismiss} />

      {!loggedIn ? (
        <div
          className="rounded-lg border border-[var(--bc-warning-100)] bg-[var(--bc-status-warning-bg)] px-3 py-2.5 text-sm text-[var(--bc-status-warning-text)]"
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
              <h2 className="text-base font-semibold text-foreground">Examples</h2>
              <button
                type="button"
                onClick={clearExamples}
                className="text-xs font-medium text-muted-foreground hover:text-primary"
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
                        ? 'border-primary bg-accent ring-1 ring-primary'
                        : 'border-border bg-card hover:border-input'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-semibold text-foreground">
                        {ex.label}
                      </span>
                      {selected ? (
                        <span className="text-[10px] font-medium text-primary">
                          ✓
                        </span>
                      ) : null}
                      <span className="rounded bg-[var(--bc-status-success-bg)] px-1 py-0.5 text-[10px] font-medium tracking-wide text-[var(--bc-status-success-text)] uppercase">
                        {mode}
                      </span>
                    </span>
                    <span className="block mt-0.5 text-xs text-muted-foreground leading-snug">
                      {ex.description}
                    </span>
                  </button>
                )
              })}
            </div>
            <p className="text-xs text-muted-foreground hidden lg:block">
              Badge shows the active mode. Drafts auto-save when not using an example.
            </p>
          </section>
        </aside>

        <div className="lg:col-span-9 space-y-4 min-w-0">
          <Tabs
            value={mode}
            onValueChange={(value) => {
              setMode(value as PlaygroundMode)
              setResult(null)
            }}
          >
            <TabsList aria-label="Playground mode" className="h-auto flex-wrap">
              {MODES.map((m) => (
                <TabsTrigger
                  key={m.id}
                  value={m.id}
                  id={`playground-tab-${m.id}`}
                  className="px-3 py-1.5 sm:px-4"
                >
                  {m.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <p className="text-sm text-muted-foreground" id="playground-mode-help">
              {modeMeta.help}
            </p>
          <TabsContent value={mode} id={`playground-panel-${mode}`} className="outline-none">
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
          </TabsContent>
          </Tabs>

          <div aria-live="polite" aria-atomic="true">
            <ResultPanel result={result} onDismiss={() => setResult(null)} panelRef={resultRef} />
          </div>
        </div>
      </div>
    </div>
  )
}
