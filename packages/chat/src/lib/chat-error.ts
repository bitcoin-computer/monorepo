/** Shown when `VITE_CHAT_MOD_SPEC` is not a transaction on this chain. */
export const MISSING_CHAT_MODULE =
  'Chat module not found on this node. Redeploy the ChatSc contract or update VITE_CHAT_MOD_SPEC.'

const MISSING_TX = /no such mempool or blockchain transaction/i

function errorParts(error: unknown): string[] {
  const parts: string[] = []
  const seen = new Set<unknown>()

  const visit = (value: unknown, depth: number) => {
    if (value == null || depth > 5) return
    if (typeof value === 'string') {
      parts.push(value)
      return
    }
    if (typeof value === 'number') {
      if (value === -5) parts.push('code:-5')
      return
    }
    if (typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    if (value instanceof Error && value.message) parts.push(value.message)
    const record = value as Record<string, unknown>
    if (record.code === -5 || record.code === '-5') parts.push('code:-5')
    for (const key of ['message', 'error', 'response', 'data', 'cause', 'body']) {
      if (key in record) visit(record[key], depth + 1)
    }
  }

  visit(error, 0)
  return parts
}

/**
 * True when encode or new failed because the module transaction is not on this chain.
 * Bitcoin RPC -5 is that lookup. The message is the same failure without a code.
 */
export function isMissingChatModule(error: unknown): boolean {
  const parts = errorParts(error)
  return parts.includes('code:-5') || MISSING_TX.test(parts.join('\n'))
}

/** User-facing text. A missing module never includes the raw RPC error. */
export function chatErrorMessage(error: unknown, fallback = 'Something went wrong.'): string {
  if (isMissingChatModule(error)) return MISSING_CHAT_MODULE
  if (error instanceof Error && error.message.trim()) return error.message
  return fallback
}

/** The wallet drawer confirms a signature. A disconnected session must not broadcast. */
export function ensureWallet(session: { connected: boolean } | null): void {
  if (session && !session.connected) throw new Error('Connect the wallet to broadcast.')
}
