import { ipBlocked, parseDatasetText, parseIp, type BlockIndex } from './geo'

/** Used only when the static host cannot see the visitor IP. Not stored. */
export const DEFAULT_IP_ECHO = 'https://api.ipify.org?format=json'
export const ACCESS_PATH = '/__compliance/access'
export const DATASET_PATH = '/geo-blocked.txt.gz'

let indexPromise: Promise<BlockIndex> | null = null

export function resetHostedIndexCache(): void {
  indexPromise = null
}

export function readEchoIp(text: string): string {
  const trimmed = text.trim()
  if (trimmed.startsWith('{')) {
    try {
      const body = JSON.parse(trimmed) as { ip?: unknown }
      return typeof body.ip === 'string' ? body.ip.trim() : ''
    } catch {
      return ''
    }
  }
  const line = trimmed.split(/\s+/)[0] ?? ''
  const value = line.startsWith('ip=') ? line.slice(3) : line
  return parseIp(value) ? value : ''
}

export async function gunzipText(bytes: Uint8Array): Promise<string> {
  if (!(bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b)) {
    return new TextDecoder().decode(bytes)
  }
  const body = new Uint8Array(bytes.byteLength)
  body.set(bytes)
  const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}

export function loadHostedIndex(fetchImpl: typeof fetch, url = DATASET_PATH): Promise<BlockIndex> {
  if (!indexPromise) {
    indexPromise = fetchImpl(url)
      .then(async (res) => {
        if (!res.ok) throw new Error('geo dataset missing')
        const bytes = new Uint8Array(await res.arrayBuffer())
        return parseDatasetText(await gunzipText(bytes))
      })
      .catch((err: unknown) => {
        indexPromise = null
        throw err
      })
  }
  return indexPromise
}

/**
 * Same-origin `/__compliance/access` wins (Vite dev and preview).
 * A static host has no such route, so the page learns its own IP and looks
 * that IP up in the dataset shipped with the build. Failure to resolve is
 * not a block.
 */
export async function decideBlocked(options: {
  geoblock: boolean
  fetchImpl?: typeof fetch
  ipEchoUrl?: string | null
  datasetUrl?: string
}): Promise<boolean> {
  if (!options.geoblock) return false
  const fetchImpl = options.fetchImpl ?? fetch
  try {
    const res = await fetchImpl(ACCESS_PATH, { cache: 'no-store' })
    if (res.ok) {
      try {
        const body = JSON.parse(await res.text()) as { blocked?: unknown }
        if (typeof body.blocked === 'boolean') return body.blocked
      } catch {
        // The static host returned the app HTML for this path.
      }
    }
  } catch {
    // No same-origin check. Fall through.
  }

  const echo = options.ipEchoUrl === undefined ? DEFAULT_IP_ECHO : options.ipEchoUrl
  if (!echo) return false
  let ip = ''
  try {
    const res = await fetchImpl(echo, { cache: 'no-store' })
    if (!res.ok) return false
    ip = readEchoIp(await res.text())
  } catch {
    return false
  }
  if (!ip) return false
  try {
    const index = await loadHostedIndex(fetchImpl, options.datasetUrl ?? DATASET_PATH)
    return ipBlocked(ip, index)
  } catch {
    return false
  }
}
