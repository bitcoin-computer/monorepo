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

export function readStoredConnection(
  chain: string,
  network: string,
  storage: Storage = localStorage,
): StoredConnection | undefined {
  // A bad chain is a config error. Do not treat it as a bad stored pair.
  const net = networks.getNetwork(chain, network)
  let raw: string | null
  try {
    raw = storage.getItem(CONNECTION_KEY)
  } catch {
    return undefined
  }
  if (!raw) return undefined
  try {
    const parsed = JSON.parse(raw) as unknown
    const connection = connectionOn(parsed, net)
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
  chain: string,
  network: string,
  storage: Storage = localStorage,
): void {
  const clean = connectionFrom(connection, chain, network)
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
 * The computer is built for this app's chain and network. A public key that
 * does not match the address throws, and an address from another network
 * throws "Invalid address" and leaves the page blank. Storage does not record
 * the network, so the pair has to match the network the app is using.
 */
function publicKeyMatchesAddress(publicKey: string, address: string, network: Network): boolean {
  if (!/^(02|03)[0-9a-fA-F]{64}$/.test(publicKey) && !/^04[0-9a-fA-F]{128}$/.test(publicKey)) {
    return false
  }
  const key = Buffer.from(publicKey, 'hex')
  const type = addressTypeOf(address)
  if (!type) return false
  return derivedAddress(key, type, network) === address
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

function connectionOn(value: unknown, network: Network): StoredConnection | undefined {
  if (!isRecord(value)) return undefined
  if (typeof value.address !== 'string' || typeof value.publicKey !== 'string') return undefined
  if (!value.address || !value.publicKey) return undefined
  if (!publicKeyMatchesAddress(value.publicKey, value.address, network)) return undefined
  return { address: value.address, publicKey: value.publicKey }
}

export function connectionFrom(
  value: unknown,
  chain: string,
  network: string,
): StoredConnection | undefined {
  return connectionOn(value, networks.getNetwork(chain, network))
}
