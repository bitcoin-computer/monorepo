import { describe, expect, it } from 'vitest'
import {
  CONNECTION_KEY,
  clearStoredConnection,
  connectionsMatch,
  readStoredConnection,
  writeStoredConnection,
} from '../src/provider/connection'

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
    writeStoredConnection(
      { address: 'ltc1q', publicKey: '02ab', mnemonic: 'secret words' } as {
        address: string
        publicKey: string
      },
      storage,
    )
    expect(JSON.parse(storage.getItem(CONNECTION_KEY) || '')).toEqual({
      address: 'ltc1q',
      publicKey: '02ab',
    })
    expect(storage.getItem(CONNECTION_KEY)).not.toContain('secret')
    expect(readStoredConnection(storage)).toEqual({ address: 'ltc1q', publicKey: '02ab' })
  })

  it('strips a mnemonic left in storage and disconnect removes the connection', () => {
    const storage = memory()
    storage.setItem(
      CONNECTION_KEY,
      JSON.stringify({ address: 'ltc1q', publicKey: '02ab', mnemonic: 'secret words' }),
    )
    expect(readStoredConnection(storage)).toEqual({ address: 'ltc1q', publicKey: '02ab' })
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
