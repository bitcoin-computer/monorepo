import { isRecord } from './protocol'

/** Public connection for this app origin. The key and the mnemonic are not stored. */
export const CONNECTION_KEY = 'bc-wallet-connection'

export type StoredConnection = {
  address: string
  publicKey: string
}

export function readStoredConnection(storage: Storage = localStorage): StoredConnection | undefined {
  let raw: string | null
  try {
    raw = storage.getItem(CONNECTION_KEY)
  } catch {
    return undefined
  }
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    const connection = connectionFrom(parsed)
    if (!connection) {
      storage.removeItem(CONNECTION_KEY)
      return undefined
    }
    const extra =
      isRecord(parsed) &&
      Object.keys(parsed).some((key) => key !== 'address' && key !== 'publicKey')
    if (extra) storage.setItem(CONNECTION_KEY, JSON.stringify(connection))
    return connection
  } catch {
    try {
      storage.removeItem(CONNECTION_KEY)
    } catch {
      // Private mode can reject the write. The caller still treats it as disconnected.
    }
    return undefined
  }
}

export function writeStoredConnection(
  connection: StoredConnection,
  storage: Storage = localStorage,
): void {
  const clean = connectionFrom(connection)
  if (!clean) return
  storage.setItem(CONNECTION_KEY, JSON.stringify(clean))
}

export function clearStoredConnection(storage: Storage = localStorage): void {
  storage.removeItem(CONNECTION_KEY)
}

/** A missing app connection matches anything. A vault that is gone or different does not. */
export function connectionsMatch(
  current: StoredConnection | undefined,
  account: StoredConnection | null,
): boolean {
  if (!current) return true
  if (!account) return false
  return current.address === account.address && current.publicKey === account.publicKey
}

export function connectionFrom(value: unknown): StoredConnection | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.address !== 'string' || typeof value.publicKey !== 'string') return undefined
  if (!value.address || !value.publicKey) return undefined
  return { address: value.address, publicKey: value.publicKey }
}
