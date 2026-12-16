/**
 * Qualification and sort for a Commodity-class market.
 *
 * A token qualifies when the SHA-256 of its deployed module source matches a
 * published class hash. Callers pass extra hashes only for a dev copy. The
 * default order is the module id, `txid:vout`, ascending. The compute market
 * is not in this repo; it imports this module the same way the DEX does.
 */
import { CommodityHelper } from './helper.js'
import { Sha256 } from './sha256.js'

/** SHA-256 of `CommodityHelper.moduleSource()` with the 18,000-block start. */
export const COMMODITY_CLASS_HASH =
  '61828673ac0bd1ad6ac35c180c0fdee106d23521fbb14097de71f6585a821220'

/**
 * SHA-256 of `export ${Class}` for the four order-book classes a registry
 * trades through. Sale is the swap package. BuyOrder, SellTxWrapper, and
 * BuyOrderTxWrapper are the dex-contracts release build. A registry qualifies
 * only when each deployed module matches its own hash, the same check as
 * `COMMODITY_CLASS_HASH`.
 */
export const SALE_CLASS_HASH =
  '1bfb0acb92fa3758c8487ec89bbcc1a44ddd164ecf13fcd2e13484d0182d0786'
export const BUY_ORDER_CLASS_HASH =
  'eaa8fb00864e45caac754ad652e90193ff135e80a181350b885f9a12b1ed3339'
export const SELL_TX_WRAPPER_CLASS_HASH =
  '103676bd2f22f03f508a0b3214e724335f1532e4a3956bbfa7f5bf4809b80528'
export const BUY_ORDER_TX_WRAPPER_CLASS_HASH =
  'a1af3b481ed228b6ef49993efa0e7be6657dde4138d3f9940ef638e05d03bdbf'

export const ORDER_BOOK_CLASS_HASHES = {
  sale: SALE_CLASS_HASH,
  buyOrder: BUY_ORDER_CLASS_HASH,
  sellTxWrapper: SELL_TX_WRAPPER_CLASS_HASH,
  buyOrderTxWrapper: BUY_ORDER_TX_WRAPPER_CLASS_HASH,
} as const

export type OrderBookClass = keyof typeof ORDER_BOOK_CLASS_HASHES

/** Published token-class hashes. A new token class is added by publishing its source hash. */
export const PUBLISHED_CLASS_HASHES: readonly string[] = [COMMODITY_CLASS_HASH]

export function moduleSourceHash(source: string): string {
  return Sha256.hash(source)
}

/**
 * SHA-256 of the regtest open-window copy: the published source with
 * `deployHeight + 18000` replaced by `deployHeight + 0`. Not a published hash.
 */
export function openWindowSourceHash(): string {
  const source = CommodityHelper.moduleSource()
  const next = source.split('deployHeight + 18000').join('deployHeight + 0')
  if (next === source) throw new Error("module source has no 'deployHeight + 18000'")
  return moduleSourceHash(next)
}

function normalizedHash(value: string): string {
  return value.trim().toLowerCase()
}

function isHash(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value)
}

/** True when `sourceHash` is a published class hash or one of `extraHashes`. */
export function classHashQualifies(sourceHash: string, extraHashes: readonly string[] = []): boolean {
  const hash = normalizedHash(sourceHash)
  if (!isHash(hash)) return false
  for (const published of PUBLISHED_CLASS_HASHES) {
    if (published === hash) return true
  }
  for (const extra of extraHashes) {
    if (normalizedHash(extra) === hash) return true
  }
  return false
}

/** True when `source` is the text of a qualifying module. */
export function moduleQualifies(source: string, extraHashes: readonly string[] = []): boolean {
  return classHashQualifies(moduleSourceHash(source), extraHashes)
}

/** True when `sourceHash` is exactly the published hash `published`. */
export function classHashIs(sourceHash: string, published: string): boolean {
  const hash = normalizedHash(sourceHash)
  const expected = normalizedHash(published)
  return isHash(hash) && hash === expected
}

/** True when `source` is the deployed text of one order-book class. */
export function orderBookSourceQualifies(kind: OrderBookClass, source: string): boolean {
  return classHashIs(moduleSourceHash(source), ORDER_BOOK_CLASS_HASHES[kind])
}

export type ListingSort = 'moduleId' | 'name' | 'date'

export type ListingRow = {
  tokenMod: string
  name?: string
  /** Deploy block height, when the caller has it. */
  deployedAt?: number | null
}

function moduleVout(vout: string): number {
  if (!/^\d+$/.test(vout)) return Number.POSITIVE_INFINITY
  return Number(vout)
}

/** Ascending deployment id. Txid compared as text, vout as an integer. */
export function compareModuleIds(a: string, b: string): number {
  const [aTx = '', aVout = ''] = a.split(':')
  const [bTx = '', bVout = ''] = b.split(':')
  const tx = aTx.toLowerCase().localeCompare(bTx.toLowerCase())
  if (tx !== 0) return tx
  return moduleVout(aVout) - moduleVout(bVout)
}

/** Default sort is module id. Name and date are optional. Price and volume are not sorts. */
export function sortListings<T extends ListingRow>(
  rows: readonly T[],
  sort: ListingSort = 'moduleId',
): T[] {
  const copy = [...rows]
  copy.sort((a, b) => {
    if (sort === 'name') {
      const byName = (a.name ?? '').localeCompare(b.name ?? '', 'en', { sensitivity: 'base' })
      if (byName !== 0) return byName
    } else if (sort === 'date') {
      const aAt = a.deployedAt ?? Number.POSITIVE_INFINITY
      const bAt = b.deployedAt ?? Number.POSITIVE_INFINITY
      if (aAt !== bAt) return aAt - bAt
    }
    return compareModuleIds(a.tokenMod, b.tokenMod)
  })
  return copy
}
