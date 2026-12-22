import { Buffer } from 'buffer'
import { address as bAddress, networks } from '@bitcoin-computer/nakamotojs'
import { describe, expect, it } from 'vitest'
import { initPsbtEcc } from '../src/provider/psbt'
import {
  CONNECTION_KEY,
  clearStoredConnection,
  connectionsMatch,
  readStoredConnection,
  writeStoredConnection,
} from '../src/provider/connection'

/** Watch-only key. Its p2pkh address on LTC regtest is derived below. */
const publicKey = '020a6ece486f4e8ccbba59b689bbfb99a8dd6b49db498c6991d6845e002b5ddf8f'
const ltcRegtest = networks.getNetwork('LTC', 'regtest')

function addressFor(type: 'p2pkh' | 'p2wpkh' | 'p2tr'): string {
  if (type === 'p2tr') initPsbtEcc()
  const address = bAddress.fromPublicKey(Buffer.from(publicKey, 'hex'), type, ltcRegtest)
  if (!address) throw new Error(`no ${type} address`)
  return address
}

function memory(): Storage {
  const values = new Map<string, string>()
  return {
    get length() {
      return values.size
    },
    clear() {
      values.clear()
    },
    getItem(key: string) {
      return values.has(key) ? values.get(key)! : null
    },
    key(index: number) {
      return [...values.keys()][index] ?? null
    },
    removeItem(key: string) {
      values.delete(key)
    },
    setItem(key: string, value: string) {
      values.set(key, value)
    },
  }
}

describe('stored wallet connection', () => {
  it('stores the address and public key and drops anything else', () => {
    const storage = memory()
    const address = addressFor('p2pkh')
    writeStoredConnection(
      { address, publicKey, mnemonic: 'secret words' } as {
        address: string
        publicKey: string
      },
      storage,
    )
    expect(JSON.parse(storage.getItem(CONNECTION_KEY) || '')).toEqual({ address, publicKey })
    expect(storage.getItem(CONNECTION_KEY)).not.toContain('secret')
    expect(readStoredConnection(storage)).toEqual({ address, publicKey })
  })

  it('keeps a witness address that this public key produces', () => {
    for (const type of ['p2wpkh', 'p2tr'] as const) {
      const storage = memory()
      const address = addressFor(type)
      storage.setItem(CONNECTION_KEY, JSON.stringify({ address, publicKey }))
      expect(readStoredConnection(storage)).toEqual({ address, publicKey })
    }
  })

  it('drops a stored pair whose public key does not match the address', () => {
    const storage = memory()
    const address = addressFor('p2pkh')
    const otherKey = `03${publicKey.slice(2)}`
    storage.setItem(CONNECTION_KEY, JSON.stringify({ address, publicKey: otherKey }))
    expect(readStoredConnection(storage)).toBeUndefined()
    expect(storage.getItem(CONNECTION_KEY)).toBeNull()
    writeStoredConnection({ address, publicKey: otherKey }, storage)
    expect(storage.getItem(CONNECTION_KEY)).toBeNull()
  })

  it('strips a mnemonic left in storage and disconnect removes the connection', () => {
    const storage = memory()
    const address = addressFor('p2pkh')
    storage.setItem(
      CONNECTION_KEY,
      JSON.stringify({ address, publicKey, mnemonic: 'secret words' }),
    )
    expect(readStoredConnection(storage)).toEqual({ address, publicKey })
    expect(storage.getItem(CONNECTION_KEY)).not.toContain('secret')
    clearStoredConnection(storage)
    expect(storage.getItem(CONNECTION_KEY)).toBeNull()
    expect(readStoredConnection(storage)).toBeUndefined()
  })

  it('forgets a connection the vault no longer matches', () => {
    const current = { address: 'ltc1q', publicKey: '02ab' }
    expect(connectionsMatch(current, current)).toBe(true)
    expect(connectionsMatch(current, null)).toBe(false)
    expect(connectionsMatch(current, { address: 'ltc1q', publicKey: '03ff' })).toBe(false)
    expect(connectionsMatch(undefined, null)).toBe(true)
    const storage = memory()
    storage.setItem(CONNECTION_KEY, 'not-json')
    expect(readStoredConnection(storage)).toBeUndefined()
    expect(storage.getItem(CONNECTION_KEY)).toBeNull()
  })
})
