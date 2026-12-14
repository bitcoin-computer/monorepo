import { address as bAddress, networks, payments } from '@bitcoin-computer/nakamotojs'

export const SOURCE_URL = 'https://www.treasury.gov/ofac/downloads/sanctions/1.0/sdn_advanced.xml'

/** One missed daily refresh still screens. Two missed days refuse. */
export const DEFAULT_MAX_AGE_MS = 48 * 60 * 60 * 1000

/** Same tickers as the vendored parser's POSSIBLE_ASSETS. LTC is required. */
export const OFAC_ASSETS = [
  'XBT',
  'ETH',
  'XMR',
  'LTC',
  'ZEC',
  'DASH',
  'BTG',
  'ETC',
  'BSV',
  'BCH',
  'XVG',
  'USDT',
  'XRP',
  'ARB',
  'BSC',
  'USDC',
  'TRX',
  'SOL',
] as const

const HEX_ASSETS = new Set(['ETH', 'ETC', 'ARB', 'BSC', 'USDC', 'USDT'])

export type SdnList = {
  sourceUrl: string
  publishDate: string | null
  sha256: string
  refreshedAt: string
  maxAgeMs: number
  ok: boolean
  error?: string
  chains: Record<string, string[]>
}

export type SdnFailureCode = 'listed' | 'missing' | 'stale' | 'refresh-failed'

export class SdnScreenError extends Error {
  readonly code: SdnFailureCode

  constructor(message: string, code: SdnFailureCode) {
    super(message)
    this.name = 'SdnScreenError'
    this.code = code
  }
}

/** OFAC records Bitcoin as XBT. Project chain codes pass through otherwise. */
export function ofacAsset(chain: string): string {
  const upper = chain.trim().toUpperCase()
  return upper === 'BTC' ? 'XBT' : upper
}

export function normalizeAddress(address: string, asset: string): string {
  const trimmed = address.trim()
  if (HEX_ASSETS.has(asset) || trimmed.startsWith('0x') || trimmed.startsWith('0X')) {
    return trimmed.toLowerCase()
  }
  return trimmed
}

export function parseList(value: unknown): SdnList | null {
  if (!value || typeof value !== 'object') return null
  const record = value as Record<string, unknown>
  if (typeof record.sourceUrl !== 'string' || typeof record.sha256 !== 'string') return null
  if (typeof record.refreshedAt !== 'string' || typeof record.ok !== 'boolean') return null
  if (!(record.publishDate === null || typeof record.publishDate === 'string')) return null
  if (!record.chains || typeof record.chains !== 'object') return null

  const chains: Record<string, string[]> = {}
  for (const [asset, addresses] of Object.entries(record.chains as Record<string, unknown>)) {
    if (!Array.isArray(addresses) || addresses.some((item) => typeof item !== 'string')) return null
    chains[asset] = addresses
  }

  const maxAgeMs =
    typeof record.maxAgeMs === 'number' && Number.isInteger(record.maxAgeMs) && record.maxAgeMs > 0
      ? record.maxAgeMs
      : DEFAULT_MAX_AGE_MS

  return {
    sourceUrl: record.sourceUrl,
    publishDate: record.publishDate,
    sha256: record.sha256,
    refreshedAt: record.refreshedAt,
    maxAgeMs,
    ok: record.ok,
    error: typeof record.error === 'string' ? record.error : undefined,
    chains,
  }
}

/** Output script for a payment address. Null when the chain has no script form. */
export function outputScript(address: string, asset: string): Buffer | null {
  if (HEX_ASSETS.has(asset)) return null
  const chain = asset === 'XBT' ? 'BTC' : asset
  let network: ReturnType<typeof networks.getNetwork>
  try {
    network = networks.getNetwork(chain, 'mainnet')
  } catch {
    return null
  }
  try {
    return bAddress.toOutputScript(address, network)
  } catch {
    // Litecoin P2SH used version 0x05 (`3…`) before the current `M…` form.
  }
  if (network.scriptHash !== 0x32) return null
  try {
    const decoded = bAddress.fromBase58Check(address)
    if (decoded.version !== 0x05) return null
    return payments.p2sh({ hash: decoded.hash }).output ?? null
  } catch {
    return null
  }
}

/** A clock a few minutes ahead of this machine is not a future-dated list. */
const CLOCK_SKEW_MS = 5 * 60 * 1000

const scriptSets = new WeakMap<SdnList, Map<string, Set<string>>>()

/** Output scripts of one chain, built once for the loaded list. */
export function listedScripts(list: SdnList, chain: string): Set<string> {
  const asset = ofacAsset(chain)
  let byAsset = scriptSets.get(list)
  if (!byAsset) {
    byAsset = new Map()
    scriptSets.set(list, byAsset)
  }
  const cached = byAsset.get(asset)
  if (cached) return new Set(cached)
  const set = new Set<string>()
  for (const address of list.chains[asset] ?? []) {
    const script = outputScript(address.trim(), asset)
    if (script) set.add(script.toString('hex'))
  }
  byAsset.set(asset, set)
  return new Set(set)
}

export function assertUsable(list: SdnList, now: number, maxAgeMs: number): void {
  if (!list.ok) {
    const detail = list.error ? `: ${list.error}` : ''
    throw new SdnScreenError(`OFAC SDN: sanctions list refresh failed${detail}`, 'refresh-failed')
  }
  const refreshedAt = Date.parse(list.refreshedAt)
  if (!Number.isFinite(refreshedAt)) {
    throw new SdnScreenError('OFAC SDN: sanctions list refresh time is unreadable', 'stale')
  }
  if (refreshedAt > now + CLOCK_SKEW_MS) {
    throw new SdnScreenError('OFAC SDN: sanctions list is dated in the future', 'stale')
  }
  if (now - refreshedAt > maxAgeMs) {
    throw new SdnScreenError('OFAC SDN: sanctions list is stale', 'stale')
  }
  const addressCount = Object.values(list.chains).reduce((sum, addresses) => sum + addresses.length, 0)
  if (addressCount === 0) {
    throw new SdnScreenError('OFAC SDN: sanctions list is empty', 'refresh-failed')
  }
}

export function listedIn(list: SdnList, address: string, chain: string): boolean {
  const asset = ofacAsset(chain)
  const addresses = list.chains[asset] ?? []
  const normalized = normalizeAddress(address, asset)
  if (addresses.some((item) => normalizeAddress(item, asset) === normalized)) return true
  const script = outputScript(address, asset)
  if (!script) return false
  return listedScripts(list, chain).has(script.toString('hex'))
}

export function assertClear(list: SdnList, address: string, chain: string, now: number, maxAgeMs: number): void {
  assertUsable(list, now, maxAgeMs)
  if (listedIn(list, address, chain)) {
    throw new SdnScreenError(`OFAC SDN: address is listed (${chain})`, 'listed')
  }
}
