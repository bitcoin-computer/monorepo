import { useEffect, useState } from 'react'
import { readJson, writeJson } from '../../utils/storage'

const STORAGE_KEY = 'bc-explorer-playground-checklist-v1'

export type ChecklistState = {
  dismissed: boolean
  pickedExample: boolean
  ranPreview: boolean
  broadcast: boolean
}

const defaultState: ChecklistState = {
  dismissed: false,
  pickedExample: false,
  ranPreview: false,
  broadcast: false,
}

function load(): ChecklistState {
  return { ...defaultState, ...(readJson<Partial<ChecklistState>>(STORAGE_KEY) ?? {}) }
}

function save(s: ChecklistState) {
  writeJson(STORAGE_KEY, s)
}

export function useChecklist(seed?: Partial<ChecklistState>) {
  const [state, setState] = useState<ChecklistState>(() => ({ ...load(), ...seed }))

  useEffect(() => {
    save(state)
  }, [state])

  return {
    state,
    mark: (key: keyof ChecklistState, value = true) =>
      setState((s) => ({ ...s, [key]: value })),
    dismiss: () => setState((s) => ({ ...s, dismissed: true })),
  }
}

export function FirstRunChecklist({
  state,
  onDismiss,
}: {
  state: ChecklistState
  onDismiss: () => void
}) {
  if (state.dismissed) return null
  if (state.pickedExample && state.ranPreview && state.broadcast) return null

  const steps: { key: keyof ChecklistState; label: string; done: boolean }[] = [
    { key: 'pickedExample', label: 'Load an example', done: state.pickedExample },
    { key: 'ranPreview', label: 'Preview (dry-run encode)', done: state.ranPreview },
    { key: 'broadcast', label: 'Broadcast on-chain', done: state.broadcast },
  ]

  return (
    <div
      className="rounded-lg border border-[var(--bc-blue-100)] bg-[var(--bc-status-info-bg)] px-3 py-2.5"
      role="region"
      aria-label="Getting started"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <p className="text-sm font-semibold text-foreground">Getting started</p>
        <button
          type="button"
          onClick={onDismiss}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Dismiss
        </button>
      </div>
      <ol className="space-y-1">
        {steps.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2 text-sm">
            <span
              className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-medium ${
                s.done
                  ? 'bg-green-500 text-white'
                  : 'bg-card text-muted-foreground border border-input'
              }`}
              aria-hidden
            >
              {s.done ? '✓' : i + 1}
            </span>
            <span
              className={
                s.done
                  ? 'text-muted-foreground line-through'
                  : 'text-foreground'
              }
            >
              {s.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
