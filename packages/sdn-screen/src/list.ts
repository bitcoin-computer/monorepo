import { createHash } from 'node:crypto'
import { mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  DEFAULT_MAX_AGE_MS,
  SOURCE_URL,
  SdnScreenError,
  type SdnList,
  assertUsable,
  listedIn,
  parseList,
} from './check.js'
import { parseSanctionedAddresses, publishDateFromXml } from './parser.js'

const PACKAGE_ROOT = fileURLToPath(new URL('../..', import.meta.url))

type Cache = { key: string; list: SdnList }

let cache: Cache | null = null

export function listPath(): string {
  return process.env.SDN_LIST_PATH || path.join(PACKAGE_ROOT, 'data', 'sdn-list.json')
}

export function configuredMaxAgeMs(): number {
  const raw = process.env.SDN_MAX_AGE_MS
  if (raw === undefined || raw === '') return DEFAULT_MAX_AGE_MS
  const value = Number(raw)
  if (!Number.isInteger(value) || value <= 0) {
    throw new SdnScreenError('OFAC SDN: SDN_MAX_AGE_MS is invalid', 'stale')
  }
  return value
}

function readRaw(file: string): SdnList | null {
  try {
    return parseList(JSON.parse(readFileSync(file, 'utf8')))
  } catch {
    return null
  }
}

function writeAtomic(file: string, list: SdnList): void {
  mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(list, null, 2)}\n`)
  renameSync(tmp, file)
  cache = null
}

function failureList(error: unknown, file: string): SdnList {
  const previous = readRaw(file)
  const message = error instanceof Error ? error.message : String(error)
  return {
    sourceUrl: SOURCE_URL,
    publishDate: previous?.publishDate ?? null,
    sha256: previous?.sha256 ?? '',
    refreshedAt: new Date().toISOString(),
    maxAgeMs: previous?.maxAgeMs ?? configuredMaxAgeOrDefault(),
    ok: false,
    error: message.slice(0, 400),
    chains: previous?.chains ?? {},
  }
}

function configuredMaxAgeOrDefault(): number {
  try {
    return configuredMaxAgeMs()
  } catch {
    return DEFAULT_MAX_AGE_MS
  }
}

/** Node reads SDN_LIST_PATH. The optional argument is the browser list URL. */
export function loadList(_source?: string): SdnList {
  const file = listPath()
  let key = ''
  try {
    const stat = statSync(file)
    key = `${file}:${stat.mtimeMs}:${stat.size}`
  } catch {
    throw new SdnScreenError('OFAC SDN: sanctions list is missing', 'missing')
  }
  if (!cache || cache.key !== key) {
    const list = readRaw(file)
    if (!list) {
      throw new SdnScreenError('OFAC SDN: sanctions list refresh failed', 'refresh-failed')
    }
    cache = { key, list }
  }
  assertUsable(cache.list, Date.now(), configuredMaxAgeMs())
  return cache.list
}

/** True when the address is on the loaded list. Throws when the list cannot be used. */
export function isListed(address: string, chain: string): boolean {
  return listedIn(loadList(), address, chain)
}

/** Refuses a listed address, a missing list, a stale list, or a failed refresh. */
export function assertNotListed(address: string, chain: string): void {
  if (isListed(address, chain)) {
    throw new SdnScreenError(`OFAC SDN: address is listed (${chain})`, 'listed')
  }
}

export type RefreshOptions = {
  /** Local XML. Omit to download the official file. Tests always pass this. */
  xmlPath?: string
  outPath?: string
  assets?: readonly string[]
}

async function downloadXml(): Promise<{ file: string; dir: string }> {
  const dir = mkdtempSync(path.join(tmpdir(), 'sdn-xml-'))
  const file = path.join(dir, 'sdn_advanced.xml')
  try {
    const response = await fetch(SOURCE_URL, { signal: AbortSignal.timeout(180_000) })
    if (!response.ok) throw new Error(`OFAC SDN: fetch failed (${response.status})`)
    writeFileSync(file, Buffer.from(await response.arrayBuffer()))
    return { file, dir }
  } catch (error) {
    rmSync(dir, { recursive: true, force: true })
    throw error
  }
}

/**
 * Parse an official (or fixture) XML and store the per-chain sets plus
 * source URL, publish date, SHA-256, and refresh time. A failed fetch or
 * parse records ok:false so later checks refuse.
 */
export async function refresh(options: RefreshOptions = {}): Promise<SdnList> {
  const file = options.outPath || listPath()
  let downloaded: string | undefined
  try {
    let xmlPath = options.xmlPath
    if (!xmlPath) {
      const downloadedXml = await downloadXml()
      xmlPath = downloadedXml.file
      downloaded = downloadedXml.dir
    }
    const bytes = readFileSync(xmlPath)
    const chains = parseSanctionedAddresses(xmlPath, options.assets)
    if (!Object.prototype.hasOwnProperty.call(chains, 'LTC')) {
      throw new Error('OFAC SDN: parser failed: Digital Currency Address - LTC is missing')
    }
    const addressCount = Object.values(chains).reduce((sum, addresses) => sum + addresses.length, 0)
    if (addressCount === 0) throw new Error('OFAC SDN: sanctions list is empty')
    const list: SdnList = {
      sourceUrl: SOURCE_URL,
      publishDate: publishDateFromXml(bytes.toString('utf8')),
      sha256: createHash('sha256').update(bytes).digest('hex'),
      refreshedAt: new Date().toISOString(),
      maxAgeMs: configuredMaxAgeOrDefault(),
      ok: true,
      chains,
    }
    writeAtomic(file, list)
    return list
  } catch (error) {
    try {
      writeAtomic(file, failureList(error, file))
    } catch {
      cache = null
    }
    throw error instanceof Error ? error : new Error(String(error))
  } finally {
    if (downloaded) rmSync(downloaded, { recursive: true, force: true })
  }
}
