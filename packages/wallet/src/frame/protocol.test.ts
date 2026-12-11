import { containsKeyMaterial } from './protocol'

describe('frame protocol', () => {
  it('rejects key material and accepts a public encode', () => {
    expect(containsKeyMaterial({ build: { exp: '1', address: 'a' } })).toBe(false)
    expect(containsKeyMaterial({ mnemonic: 'words' })).toBe(true)
    expect(containsKeyMaterial({ build: { privateKey: '00' } })).toBe(true)
  })
})
