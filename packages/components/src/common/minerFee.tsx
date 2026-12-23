import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { ComputerContext } from '../ComputerContext'

/** The computer methods the miner-fee field uses. */
export type MinerFeeComputer = {
  rpc(method: string, params: string): Promise<unknown>
  setFee(fee: number): void
}

// Same bound as the wallet Send form: 10000 sat/byte is already far above a normal rate.
const MAX_SAT_PER_BYTE = 10000

/** A typed rate is a plain positive whole number of at most 10000 satoshis per byte. */
export function readMinerFee(value: string): number | null {
  const text = value.trim()
  if (!/^[1-9]\d*$/.test(text)) return null
  const rate = Number(text)
  if (!Number.isSafeInteger(rate) || rate <= 0 || rate > MAX_SAT_PER_BYTE) return null
  return rate
}

/**
 * Asks the connected node for its fee estimate (estimatesmartfee, 6 blocks) and returns it in
 * satoshis per byte, rounded up. Returns null when the node has no estimate or cannot be asked.
 * The node is the one the computer is configured with (its URL comes from the app config).
 */
export async function estimateMinerFee(
  computer: Pick<MinerFeeComputer, 'rpc'>,
): Promise<number | null> {
  try {
    // One confirmation target. The mode is omitted so chains that accept only that argument still answer.
    const result = (await computer.rpc('estimatesmartfee', '6')) as {
      feerate?: unknown
    } | null
    const feerate = result?.feerate
    if (typeof feerate !== 'number' || !Number.isFinite(feerate) || feerate <= 0) return null
    // feerate is coins per 1000 bytes.
    return Math.max(1, Math.ceil((feerate * 1e8) / 1000 - 1e-9))
  } catch {
    return null
  }
}

export type MinerFeeSource = 'loading' | 'estimate' | 'edited' | 'missing'

type MinerFeeState = {
  value: string
  source: MinerFeeSource
  rate: number | null
  setValue: (value: string) => void
}

const MinerFeeContext = createContext<MinerFeeState | null>(null)

/** Loads the connected node's fee estimate once and holds the miner fee the user sees. */
export function MinerFeeProvider({ children }: { children: ReactNode }) {
  const computer = useContext(ComputerContext) as unknown as MinerFeeComputer
  const [value, setValueState] = useState('')
  const [source, setSource] = useState<MinerFeeSource>('loading')
  const edited = useRef(false)

  useEffect(() => {
    let cancelled = false
    void estimateMinerFee(computer).then((rate) => {
      if (cancelled || edited.current) return
      if (rate === null) {
        setSource('missing')
      } else {
        setValueState(String(rate))
        setSource('estimate')
      }
    })
    return () => {
      cancelled = true
    }
  }, [computer])

  const setValue = (next: string) => {
    edited.current = true
    setValueState(next)
    setSource('edited')
  }

  return (
    <MinerFeeContext.Provider value={{ value, source, rate: readMinerFee(value), setValue }}>
      {children}
    </MinerFeeContext.Provider>
  )
}

/**
 * Call right before building a transaction. Sets the computer's fee to the miner-fee field and
 * returns true. Returns false when the field has no valid rate, so the caller does not build.
 * Without a MinerFeeProvider (other apps) it returns true and leaves the fee unchanged.
 */
export function useApplyMinerFee(): (computer: Pick<MinerFeeComputer, 'setFee'>) => boolean {
  const state = useContext(MinerFeeContext)
  return (computer) => {
    if (!state) return true
    if (state.source === 'loading' || state.rate === null) return false
    computer.setFee(state.rate)
    return true
  }
}

/** True when a transaction may be built: always outside a MinerFeeProvider. */
export function useMinerFeeReady(): boolean {
  const state = useContext(MinerFeeContext)
  if (!state) return true
  return state.source !== 'loading' && state.rate !== null
}

export const MINER_FEE_REQUIRED = 'Enter a miner fee before building the transaction.'

function sourceText(source: MinerFeeSource, hasRate: boolean): string {
  if (source === 'loading') return 'Loading the estimate from the connected node…'
  if (source === 'estimate') return 'Estimate from the connected node'
  if (source === 'missing' && !hasRate) return 'No estimate available. Enter a miner fee.'
  return 'Entered by you'
}

/** Editable miner-fee field. The rate is a whole number of satoshis per byte. */
export function MinerFeeField({ className = '' }: { className?: string }) {
  const state = useContext(MinerFeeContext)
  if (!state) return null
  const { value, source, rate, setValue } = state
  return (
    <div className={`flex flex-wrap items-center gap-2 text-sm ${className}`}>
      <label htmlFor="miner-fee" className="font-medium text-gray-700 dark:text-gray-200">
        Miner fee (sat/byte)
      </label>
      <input
        id="miner-fee"
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        className="w-24 rounded-md border border-gray-300 px-2 py-1 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
      />
      <span className="text-xs text-gray-500 dark:text-gray-400">
        Whole number of satoshis per byte.
      </span>
      <span className="text-xs text-gray-500 dark:text-gray-400" data-testid="miner-fee-source">
        {sourceText(source, rate !== null)}
      </span>
    </div>
  )
}
