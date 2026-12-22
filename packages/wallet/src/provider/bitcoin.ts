import { Buffer } from 'buffer'
import { Transaction as BcTransaction } from '@bitcoin-computer/lib'

/** What the sandboxed frame can replay. Revisions are `txid:vout`, as `encode` expects. */
export type TransitionBuild = {
  exp: string
  env: Record<string, string>
  mod?: string
}

export type BitcoinObject = {
  owners: string[]
  satoshis: number
}

/**
 * Read from the transaction being signed. This is not an evaluated effect.
 * `build` is set only for a public transition the frame can replay.
 */
export type BitcoinPayload = {
  kind: 'transition' | 'module' | 'encrypted' | 'offchain'
  exp?: string
  mod?: string
  moduleSource?: string
  objects: BitcoinObject[]
  build?: TransitionBuild
}

type InputRef = { hash?: Uint8Array; index?: number }

type ChainTx = {
  onChainMetaData?: unknown
  ownerData?: { _owners?: string | string[]; _satoshis?: bigint | number }[]
  ins?: InputRef[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function chainTxFromHex(hex: string): ChainTx | undefined {
  const Tx = BcTransaction as unknown as { fromHex?: (value: string) => ChainTx }
  if (!Tx.fromHex) return undefined
  return Tx.fromHex(hex)
}

function ownersOf(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value]
  if (!Array.isArray(value)) return []
  return value.filter((item): item is string => typeof item === 'string' && item.length > 0)
}

function satoshisOf(value: unknown): number {
  if (typeof value === 'bigint') return Number(value)
  if (typeof value === 'number' && Number.isFinite(value)) return value
  return 0
}

function objectsOf(ownerData: unknown): BitcoinObject[] {
  if (!Array.isArray(ownerData)) return []
  return ownerData.map((entry) => {
    if (!isRecord(entry)) return { owners: [], satoshis: 0 }
    return { owners: ownersOf(entry._owners), satoshis: satoshisOf(entry._satoshis) }
  })
}

function metadataKind(meta: unknown): BitcoinPayload['kind'] | 'none' {
  if (!isRecord(meta)) return 'none'
  if (meta.__cypher != null || meta.__secrets != null) return 'encrypted'
  if (typeof meta.ept === 'string') return 'module'
  if (typeof meta.exp === 'string') return 'transition'
  if (typeof meta._url === 'string') return 'offchain'
  return 'none'
}

/**
 * Map on-chain env indexes to revisions. A non-integer index is rejected:
 * encode writes integers, and property access would coerce "0" into input 0.
 */
export function transitionBuildFrom(meta: unknown, ins: InputRef[]): TransitionBuild | undefined {
  if (!isRecord(meta) || typeof meta.exp !== 'string' || meta.exp.length === 0) return undefined
  if (meta.__cypher != null || meta.__secrets != null || typeof meta.ept === 'string') return undefined
  if (meta.mod !== undefined && typeof meta.mod !== 'string') return undefined
  if (!isRecord(meta.env)) return undefined
  const env: Record<string, string> = {}
  for (const [key, idx] of Object.entries(meta.env)) {
    if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0) return undefined
    const input = ins[idx]
    if (!input?.hash || typeof input.index !== 'number') return undefined
    env[key] = `${Buffer.from(input.hash).reverse().toString('hex')}:${input.index}`
  }
  const build: TransitionBuild = { exp: meta.exp, env }
  if (typeof meta.mod === 'string' && meta.mod.length > 0) build.mod = meta.mod
  return build
}

/** Bitcoin Computer payload carried by this raw transaction, if it has one. */
export function bitcoinFromHex(hex: string): BitcoinPayload | undefined {
  try {
    const tx = chainTxFromHex(hex)
    if (!tx) return undefined
    const meta = tx.onChainMetaData
    const objects = objectsOf(tx.ownerData)
    const kind = metadataKind(meta)
    if (kind === 'none' && objects.length === 0) return undefined
    const payload: BitcoinPayload = {
      kind: kind === 'none' ? 'transition' : kind,
      objects,
    }
    if (isRecord(meta)) {
      if (typeof meta.exp === 'string') payload.exp = meta.exp
      if (typeof meta.mod === 'string' && meta.mod.length > 0) payload.mod = meta.mod
      if (typeof meta.ept === 'string') payload.moduleSource = meta.ept
      const build = transitionBuildFrom(meta, tx.ins ?? [])
      if (build) payload.build = build
    }
    return payload
  } catch {
    return undefined
  }
}

/** Owners of output `vout` when that output is a Bitcoin Computer object. */
export function ownersAt(txHex: string, vout: number): string[] | undefined {
  const object = bitcoinFromHex(txHex)?.objects[vout]
  return object ? object.owners : undefined
}

/** What the confirmation card says about evaluation. The effect is shown only when `verified`. */
export function confirmationNote(payload: BitcoinPayload | undefined, verified: boolean): string {
  if (verified) return 'The wallet replayed this transaction. The effect below is that result.'
  if (!payload) {
    return 'This transaction has no Bitcoin Computer payload. The wallet did not replay an effect. The inputs and outputs below are what you sign.'
  }
  if (payload.kind === 'encrypted') {
    return 'The expression is encrypted, so the effect is not verified. Owners and amounts below are read from the outputs you are signing.'
  }
  if (payload.kind === 'module') {
    return 'This transaction deploys a module. The source below was read from the transaction and was not executed, so the effect is not verified.'
  }
  if (payload.kind === 'offchain') {
    return 'The expression is not stored in this transaction, so the effect is not verified. Owners and amounts below are read from the outputs you are signing.'
  }
  return 'The wallet could not replay this transaction, so the effect is not verified. The expression, owners, and amounts below are read from the transaction you are signing.'
}
