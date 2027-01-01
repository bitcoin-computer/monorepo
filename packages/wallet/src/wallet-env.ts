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

/** Drops the user-content host, its subdomains, and a wildcard ancestor. */
export function withoutUserContentAncestors(
  ancestors: string,
  userContentOrigin: string | undefined,
): string {
  const banned = hostnameOf(userContentOrigin)
  if (!banned) return ancestors
  const trimmed = ancestors.trim()
  if (!trimmed || trimmed === "'none'") return trimmed || "'none'"
  const kept = trimmed.split(/\s+/).filter((part) => {
    if (part === '*') return false
    const host = hostnameOf(part)
    if (!host) return true
    return host !== banned && !host.endsWith(`.${banned}`)
  })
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
 * Key-page policy. No unsafe-eval.
 *
 * Loading the library runs caught eval probes (SES lockdown tries to repair
 * function constructors, then functionConstructorsRefuse tries four more; up
 * to eight calls). This policy does not set report-uri or report-to, so those
 * caught probes are not delivered to a report endpoint. A meta tag cannot add
 * unsafe-eval or sandbox, so the frame page has its own response header.
 *
 * frame-ancestors also drops the user-content origin. The wallet does not embed it.
 * Formular is embedded in CSS as a data URL, so font-src allows data:.
 */
export function contentSecurityPolicy(config: {
  nodeUrl: string
  frameAncestors: string
  dev: boolean
  connectSrc?: string
  userContentOrigin?: string
  walletOrigin?: string
}): string {
  const ancestors = withoutUserContentAncestors(
    config.frameAncestors.trim() || (config.dev ? DEV_FRAME_ANCESTORS : "'none'"),
    config.userContentOrigin,
  )
  const scriptSrc = config.dev ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'"
  const frameSrc = config.walletOrigin ?? "'self'"
  return [
    "default-src 'none'",
    scriptSrc,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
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
    "font-src 'self' data:",
    `connect-src ${connectSrcList(config)}`,
    `frame-ancestors ${framePageAncestors(config)}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    'sandbox allow-scripts',
  ].join('; ')
}

export function isFramePath(urlPath: string): boolean {
  const path = urlPath.split('?')[0]
  return path === '/frame' || path === '/frame/' || path === '/frame.html'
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
