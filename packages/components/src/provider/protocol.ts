/** Origin-checked provider messages. Shaped like Sats Connect signPsbt. */

export const PROVIDER_CHANNEL = 'bc-wallet-provider'
export const DRAWER_PATH = '/drawer'

export const DECLINED = 'The request was declined.'
export const CLOSED = 'The wallet was closed.'

export type EffectView = {
  res?: unknown
  env?: unknown
}

/** Public watch-only encode. The frame may run this. Keys never belong here. */
export type EncodeBuild = {
  exp: string
  env?: Record<string, string>
  mod?: string
  fund?: boolean
  address: string
  publicKey?: string
  chain: string
  network: string
  url: string
}

export type SignPsbtParams = {
  /** Base64 PSBT. */
  psbt: string
  /** Address to the input indexes that address should sign. */
  signInputs: Record<string, number[]>
  /** Default false. The app broadcasts the signed transaction. */
  broadcast?: boolean
  /** Caller's view of the effect. The wallet shows its own inputs, outputs, and fee. */
  effect?: EffectView
  /** When set, the sandboxed frame encodes this and the unsigned transaction must match the PSBT. */
  build?: EncodeBuild
}

export type AddressResult = {
  address: string
  publicKey: string
}

export type SignPsbtResult = {
  psbt: string
  txid?: string
}

export type ProviderMethod =
  | 'getAddresses'
  | 'signPsbt'
  | 'disconnect'
  | 'close'
  | 'checkConnection'

export type ProviderRequest = {
  channel: typeof PROVIDER_CHANNEL
  id: string
  method: ProviderMethod
  params?: SignPsbtParams
}

export type ProviderResponse = {
  channel: typeof PROVIDER_CHANNEL
  id: string
  result?: unknown
  error?: { message: string }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function parseRequest(data: unknown): ProviderRequest | undefined {
  if (!isRecord(data)) return undefined
  if (data.channel !== PROVIDER_CHANNEL) return undefined
  if (typeof data.id !== 'string' || data.id.length === 0) return undefined
  if (
    data.method !== 'getAddresses' &&
    data.method !== 'signPsbt' &&
    data.method !== 'disconnect' &&
    data.method !== 'close'
  )
    return undefined
  return {
    channel: PROVIDER_CHANNEL,
    id: data.id,
    method: data.method,
    params: isRecord(data.params) ? (data.params as SignPsbtParams) : undefined,
  }
}

export function parentOrigins(frameAncestors: string): string[] {
  const origins: string[] = []
  for (const part of frameAncestors.split(/\s+/)) {
    if (!part || part === 'none' || part === "'none'") continue
    try {
      const origin = new URL(part).origin
      if (origin && origin !== 'null') origins.push(origin)
    } catch {
      // Not a URL. Skip it.
    }
  }
  return origins
}

export function originAllowed(origin: string, frameAncestors: string): boolean {
  return parentOrigins(frameAncestors).includes(origin)
}

export function indexesForAddress(
  signInputs: Record<string, number[]> | undefined,
  address: string,
): number[] | undefined {
  if (!signInputs || typeof signInputs !== 'object') return undefined
  const listed = signInputs[address]
  if (!Array.isArray(listed) || listed.length === 0) return undefined
  if (!listed.every((index) => Number.isInteger(index) && index >= 0)) return undefined
  return listed
}
