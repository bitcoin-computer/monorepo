// @ts-check

/** @param {string | undefined} value */
export function originOf(value) {
  if (!value) return undefined
  try {
    return new URL(value).origin
  } catch {
    return undefined
  }
}

/**
 * Tight policy for the user-content host.
 * script-src allows unsafe-eval because the frame runs user code with new Function.
 * The source is the host itself. A sandboxed document has an opaque origin, so 'self'
 * would not match the script URL. Callers pass that host; otherwise the policy uses 'self'.
 * The only wildcard is frame-ancestors, and only when no embedder list is set.
 * frame-src is none, so this host cannot frame the wallet.
 *
 * @param {{ embedders?: string, walletOrigin?: string, origin?: string }} [options]
 */
export function userContentCsp(options = {}) {
  const ancestors = frameAncestors(options.embedders, options.walletOrigin)
  const host = originOf(options.origin) || "'self'"
  return [
    "default-src 'none'",
    `script-src ${host} 'unsafe-eval'`,
    `style-src ${host}`,
    `img-src ${host} data:`,
    `font-src ${host}`,
    "connect-src 'none'",
    "frame-src 'none'",
    `frame-ancestors ${ancestors}`,
    "base-uri 'none'",
    "form-action 'none'",
    "object-src 'none'",
    "navigate-to 'self'",
  ].join('; ')
}

/**
 * @param {string | undefined} embedders
 * @param {string | undefined} walletOrigin
 */
function frameAncestors(embedders, walletOrigin) {
  const wallet = originOf(walletOrigin)
  const raw = typeof embedders === 'string' ? embedders.trim() : ''
  if (!raw) return '*'
  /** @type {string[]} */
  const kept = []
  for (const part of raw.split(/\s+/)) {
    if (!part || part === '*' || part === "'none'" || part === "'self'") continue
    const origin = originOf(part)
    if (!origin || origin === 'null') continue
    if (wallet && origin === wallet) continue
    kept.push(origin)
  }
  return kept.length > 0 ? kept.join(' ') : "'none'"
}

/** @param {string} html @param {string | undefined} walletOrigin */
export function withRefusedEmbedder(html, walletOrigin) {
  const origin = originOf(walletOrigin) ?? ''
  const safe = origin.replace(/"/g, '')
  return html.replace(
    'name="bc-refuse-embedder" content=""',
    `name="bc-refuse-embedder" content="${safe}"`,
  )
}
