/** Public wallet origin settings. No key material belongs in this file. */

export const DEFAULT_NODE_URL = 'http://127.0.0.1:1031'
export const DEFAULT_PORT = 1033

/** Local parents used when FRAME_ANCESTORS is unset and the app is in development. */
export const DEV_FRAME_ANCESTORS = [
  'http://localhost:1032',
  'http://127.0.0.1:1032',
  'http://localhost:1030',
  'http://127.0.0.1:1030',
  'http://localhost:1033',
  'http://127.0.0.1:1033',
  'http://localhost:1034',
  'http://127.0.0.1:1034',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
].join(' ')

const CHAINS = new Set(['LTC', 'BTC', 'PEPE', 'DOGE'])
const NETWORKS = new Set(['mainnet', 'testnet', 'regtest'])

export type WalletConfig = {
  chain: string
  network: string
  nodeUrl: string
  walletOrigin: string
  frameAncestors: string
  /** Space-separated URLs. Each origin is added to connect-src. Unset adds nothing. */
  connectSrc: string
  /** Set only so frame-ancestors can drop this host. The wallet does not embed it. */
  userContentOrigin?: string
  dev: boolean
}

export type ConfigSource = {
  env: Record<string, string | undefined>
  pageOrigin: string
  dev: boolean
}

function pick(env: Record<string, string | undefined>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (trimmed && trimmed !== 'undefined' && trimmed !== 'null') return trimmed
  }
  return undefined
}

export function originOf(url: string): string | undefined {
  try {
    return new URL(url).origin
  } catch {
    return undefined
  }
}

/** Strips a path or trailing slash. A set but invalid value is an error. */
export function requireHttpOrigin(value: string): string {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`WALLET_ORIGIN is not a valid origin: ${value}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`WALLET_ORIGIN is not a valid origin: ${value}`)
  }
  return url.origin
}

function hostnameOf(value: string | undefined): string | undefined {
  if (!value) return undefined
  try {
    return new URL(value).hostname.toLowerCase()
  } catch {
    return undefined
  }
}

const EXACT_ORIGIN = /^[a-z][a-z0-9+.-]*:\/\/[^/?#\\\s]+$/i

/**
 * scheme://host[:port] only. Wildcards, scheme-only sources, paths, queries,
 * fragments, and 'self' are rejected so frame-ancestors and postMessage cannot disagree.
 */
function exactOrigin(value: string): string {
  if (!EXACT_ORIGIN.test(value) || value.includes('*') || value.includes('@')) {
    throw new Error(`FRAME_ANCESTORS entry is not an exact origin: ${value}`)
  }
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`FRAME_ANCESTORS entry is not an exact origin: ${value}`)
  }
  const hostname = url.hostname
  const hostOk =
    hostname.length > 0 &&
    !hostname.includes('*') &&
    !hostname.startsWith('.') &&
    !hostname.endsWith('.') &&
    (hostname.includes(':')
      ? /^[0-9a-f:]+$/i.test(hostname)
      : /^[a-z0-9.-]+$/i.test(hostname) && !hostname.includes('..'))
  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username !== '' ||
    url.password !== '' ||
    url.pathname !== '/' ||
    url.search !== '' ||
    url.hash !== '' ||
    url.origin === 'null' ||
    !hostOk
  ) {
    throw new Error(`FRAME_ANCESTORS entry is not an exact origin: ${value}`)
  }
  return url.origin
}

/** Exact origins, or 'none'. The user-content host and its subdomains are removed. */
export function withoutUserContentAncestors(
  ancestors: string,
  userContentOrigin: string | undefined,
): string {
  const trimmed = ancestors.trim()
  if (!trimmed || trimmed === "'none'") return "'none'"
  const origins: string[] = []
  for (const part of trimmed.split(/\s+/)) {
    const origin = exactOrigin(part)
    if (!origins.includes(origin)) origins.push(origin)
  }
  const banned = hostnameOf(userContentOrigin)
  const kept = banned
    ? origins.filter((origin) => {
        const host = hostnameOf(origin)
        return !!host && host !== banned && !host.endsWith(`.${banned}`)
      })
    : origins
  return kept.length > 0 ? kept.join(' ') : "'none'"
}

/** Relying-party id is the wallet host itself, not a parent domain. */
export function relyingPartyId(origin: string): string {
  return new URL(origin).hostname
}

export function configFrom(source: ConfigSource): WalletConfig {
  const chainRaw = pick(source.env, ['CHAIN', 'VITE_CHAIN'])?.toUpperCase()
  const networkRaw = pick(source.env, ['NETWORK', 'VITE_NETWORK'])?.toLowerCase()
  if (chainRaw && !CHAINS.has(chainRaw)) throw new Error(`Unknown chain ${chainRaw}.`)
  if (networkRaw && !NETWORKS.has(networkRaw)) throw new Error(`Unknown network ${networkRaw}.`)
  const chain = chainRaw ?? 'LTC'
  const network = networkRaw ?? (source.dev ? 'regtest' : 'mainnet')
  const nodeUrl = pick(source.env, ['NODE_URL', 'VITE_URL']) ?? DEFAULT_NODE_URL
  const requestedOrigin = pick(source.env, ['WALLET_ORIGIN'])
  const walletOrigin = requestedOrigin ? requireHttpOrigin(requestedOrigin) : source.pageOrigin
  const userContentRaw = pick(source.env, ['USER_CONTENT_ORIGIN'])
  const userContentOrigin = userContentRaw ? originOf(userContentRaw) : undefined
  const frameAncestors = withoutUserContentAncestors(
    pick(source.env, ['FRAME_ANCESTORS']) ?? (source.dev ? DEV_FRAME_ANCESTORS : "'none'"),
    userContentOrigin,
  )
  const connectSrc = pick(source.env, ['CONNECT_SRC']) ?? ''
  return {
    chain,
    network,
    nodeUrl,
    walletOrigin,
    frameAncestors,
    connectSrc,
    userContentOrigin,
    dev: source.dev,
  }
}

function connectOrigins(value: string | undefined): string[] {
  if (!value) return []
  const origins: string[] = []
  for (const part of value.split(/\s+/)) {
    if (part.includes(';') || part.includes(',')) {
      throw new Error('CONNECT_SRC entry must not contain ";" or ",".')
    }
    const origin = originOf(part)
    if (origin && origin !== 'null') origins.push(origin)
  }
  return origins
}

function connectSrcList(config: { nodeUrl: string; dev: boolean; connectSrc?: string }): string {
  const connect = new Set(["'self'"])
  const nodeOrigin = originOf(config.nodeUrl)
  if (nodeOrigin) {
    connect.add(nodeOrigin)
    if (nodeOrigin.startsWith('http://')) connect.add(`ws://${nodeOrigin.slice('http://'.length)}`)
    if (nodeOrigin.startsWith('https://'))
      connect.add(`wss://${nodeOrigin.slice('https://'.length)}`)
  }
  for (const origin of connectOrigins(config.connectSrc)) connect.add(origin)
  if (config.dev) {
    connect.add('ws://localhost:1033')
    connect.add('ws://127.0.0.1:1033')
  }
  return [...connect].join(' ')
}

/**
 * Wallet-page policy. No unsafe-eval.
 *
 * Loading the library runs caught eval probes (SES lockdown tries to repair
 * function constructors, then functionConstructorsRefuse tries four more; up
 * to eight calls). This policy does not set report-uri or report-to, so those
 * caught probes are not delivered to a report endpoint. A meta tag cannot add
 * unsafe-eval or sandbox, so the frame page has its own response header.
 *
 * The full wallet, including Send, sends frame-ancestors 'none'. Pass 'drawer'
 * for /drawer, which lists only the configured exact origins. The user-content
 * host is not one of them.
 */
export function contentSecurityPolicy(
  config: {
    nodeUrl: string
    frameAncestors: string
    dev: boolean
    connectSrc?: string
    userContentOrigin?: string
    walletOrigin?: string
  },
  role: 'page' | 'drawer' = 'page',
): string {
  const listed = withoutUserContentAncestors(
    config.frameAncestors.trim() || (config.dev ? DEV_FRAME_ANCESTORS : "'none'"),
    config.userContentOrigin,
  )
  const ancestors = role === 'drawer' ? listed : "'none'"
  const scriptSrc = config.dev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'"
  const frameSrc = config.walletOrigin ?? "'self'"
  return [
    "default-src 'none'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connectSrcList(config)}`,
    `frame-src ${frameSrc}`,
    `frame-ancestors ${ancestors}`,
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ')
}

function framePageAncestors(config: {
  walletOrigin?: string
  frameAncestors?: string
  userContentOrigin?: string
  dev?: boolean
}): string {
  const base = withoutUserContentAncestors(
    config.frameAncestors?.trim() || (config.dev ? DEV_FRAME_ANCESTORS : "'none'"),
    config.userContentOrigin,
  )
  const parts: string[] = []
  if (config.walletOrigin) parts.push(config.walletOrigin)
  if (base && base !== "'none'") {
    for (const part of base.split(/\s+/)) {
      if (part && !parts.includes(part)) parts.push(part)
    }
  }
  return parts.length > 0 ? parts.join(' ') : "'none'"
}

/**
 * Frame-page policy. unsafe-eval is allowed only here, because the frame builds
 * the unsigned transaction. `sandbox allow-scripts` is a response header: a meta
 * tag cannot set sandbox, and an iframe attribute does not apply when this URL
 * is opened directly.
 */
export function frameContentSecurityPolicy(config: {
  nodeUrl: string
  dev: boolean
  connectSrc?: string
  walletOrigin?: string
  frameAncestors?: string
  userContentOrigin?: string
}): string {
  // A sandboxed document has a null origin, so 'self' does not match this host.
  // The wallet origin is listed so the frame can still load its own scripts.
  const host = config.walletOrigin ? ` ${config.walletOrigin}` : ''
  const scriptSrc = config.dev
    ? `script-src 'self' 'unsafe-inline' 'unsafe-eval'${host}`
    : `script-src 'self' 'unsafe-eval'${host}`
  return [
    "default-src 'none'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${connectSrcList(config)}`,
    `frame-ancestors ${framePageAncestors(config)}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    'sandbox allow-scripts',
  ].join('; ')
}

/** Response for a path that is not a document. Malformed encoding uses this, not the wallet policy. */
export const REJECTED_PATH_POLICY = "default-src 'none'; frame-ancestors 'none'"

const BAD_REQUEST_URL = 'Bad request URL'

function hasControl(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    if (code <= 31 || code === 127) return true
  }
  return false
}

/**
 * One pathname for the file and the CSP. Decodes once, drops dot segments, and
 * maps trailing-dot or case variants of /frame.html onto that file.
 * Throws when percent-encoding is malformed.
 */
export function canonicalPathname(urlPath: string): string {
  const queryAt = urlPath.indexOf('?')
  const raw = queryAt === -1 ? urlPath : urlPath.slice(0, queryAt)
  if (!raw.startsWith('/') || raw.includes('\\') || raw.includes('\0')) {
    throw new Error(BAD_REQUEST_URL)
  }
  let decoded: string
  try {
    decoded = decodeURIComponent(raw)
  } catch {
    throw new Error(BAD_REQUEST_URL)
  }
  if (decoded.includes('\\') || hasControl(decoded)) {
    throw new Error(BAD_REQUEST_URL)
  }
  const segments: string[] = []
  for (const segment of decoded.split('/')) {
    if (segment === '' || segment === '.') continue
    if (segment === '..') {
      segments.pop()
      continue
    }
    segments.push(segment)
  }
  if (segments.length === 1 && /^frame\.html[. ]*$/i.test(segments[0])) {
    segments[0] = 'frame.html'
  }
  return `/${segments.join('/')}`
}

/** Sandboxed frame document, including extra segments that must not serve the wallet. */
export function isFrameRequest(pathname: string): boolean {
  if (pathname === '/frame.html' || pathname === '/frame' || pathname === '/frame/') return true
  return pathname.toLowerCase().startsWith('/frame.html/')
}

/** /drawer only. A trailing slash is already collapsed by canonicalPathname. */
export function isDrawerPathname(pathname: string): boolean {
  return pathname === '/drawer'
}

export function isFramePath(urlPath: string): boolean {
  return isFrameRequest(canonicalPathname(urlPath))
}

/** Runtime config for the page. Values here are public. */
export function publicConfigScript(config: WalletConfig): string {
  const body: Record<string, string> = {
    WALLET_ORIGIN: config.walletOrigin,
    NODE_URL: config.nodeUrl,
    FRAME_ANCESTORS: config.frameAncestors,
    CHAIN: config.chain,
    NETWORK: config.network,
  }
  if (config.connectSrc) body.CONNECT_SRC = config.connectSrc
  return `window.__BC_WALLET_CONFIG__ = ${JSON.stringify(body)}\n`
}
