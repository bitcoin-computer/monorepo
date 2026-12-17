const UNREACHABLE = new Set([
  'ECONNREFUSED',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ERR_NETWORK',
  'ECONNRESET',
])

type WithCause = {
  code?: string
  message?: string
  response?: unknown
  cause?: { code?: string; message?: string }
  config?: { url?: string; baseURL?: string }
}

function asError(error: unknown): WithCause | undefined {
  if (!error || typeof error !== 'object') return undefined
  return error as WithCause
}

/** The node never answered. An HTTP status, including 500, is a response. */
export function isNodeUnreachable(error: unknown): boolean {
  const err = asError(error)
  if (!err || err.response) return false
  const code = err.code || err.cause?.code
  if (code && UNREACHABLE.has(code)) return true
  const message = err.message || err.cause?.message || ''
  return (
    message === 'Network Error' ||
    message === 'Failed to fetch' ||
    message.startsWith('NetworkError') ||
    /ECONNREFUSED|ENOTFOUND|getaddrinfo/.test(message)
  )
}

function originOf(error: unknown): string | undefined {
  const config = asError(error)?.config
  if (!config?.url) return undefined
  try {
    return new URL(config.url, config.baseURL).origin
  } catch {
    return undefined
  }
}

/** One or two lines. Undefined when this is not a down node. */
export function explainNodeError(error: unknown, fallbackUrl?: string): string | undefined {
  if (!isNodeUnreachable(error)) return undefined
  const url = originOf(error) || fallbackUrl
  const where = url ? `at ${url}` : 'at its URL'
  return `Can't reach the node ${where}. Start it and leave it running. See packages/node/README.md.`
}

export function userFacingError(
  error: unknown,
  fallback = 'Something went wrong.',
  fallbackUrl?: string,
): string {
  return (
    explainNodeError(error, fallbackUrl) ||
    (error instanceof Error && error.message ? error.message : fallback)
  )
}
