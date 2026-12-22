import { Buffer } from 'buffer'
import { address as bAddress, networks, type Network } from '@bitcoin-computer/nakamotojs'
import { initPsbtEcc } from './psbt'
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

/**
 * Computer throws "publicKey does not match address" for a pair that does not
 * belong together. Storage does not record the chain, so try each network.
 */
function publicKeyMatchesAddress(publicKey: string, address: string): boolean {
  if (!/^(02|03)[0-9a-fA-F]{64}$/.test(publicKey) && !/^04[0-9a-fA-F]{128}$/.test(publicKey)) {
    return false
  }
  const key = Buffer.from(publicKey, 'hex')
  const type = addressTypeOf(address)
  if (!type) return false
  for (const network of Object.values(networks.NETWORKS)) {
    if (derivedAddress(key, type, network) === address) return true
  }
  return false
}

function addressTypeOf(address: string): 'p2pkh' | 'p2wpkh' | 'p2tr' | undefined {
  try {
    bAddress.fromBase58Check(address)
    return 'p2pkh'
  } catch {
    // A witness address is bech32, not base58.
  }
  try {
    const decoded = bAddress.fromBech32(address)
    if (decoded.version === 0 && decoded.data.length === 20) return 'p2wpkh'
    if (decoded.version === 1 && decoded.data.length === 32) return 'p2tr'
  } catch {
    // Not an address this wallet stores.
  }
  return undefined
}

function derivedAddress(
  publicKey: Buffer,
  type: 'p2pkh' | 'p2wpkh' | 'p2tr',
  network: Network,
): string | undefined {
  try {
    if (type === 'p2tr') initPsbtEcc()
    return bAddress.fromPublicKey(publicKey, type, network) || undefined
  } catch {
    return undefined
  }
}

export function connectionFrom(value: unknown): StoredConnection | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.address !== 'string' || typeof value.publicKey !== 'string') return undefined
  if (!value.address || !value.publicKey) return undefined
  if (!publicKeyMatchesAddress(value.publicKey, value.address)) return undefined
  return { address: value.address, publicKey: value.publicKey }
}
