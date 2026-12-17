import { describe, expect, it } from 'vitest'
import { readAppConfig } from '../src/provider/app-config'
import { indexesForAddress, originAllowed, parentOrigins, parseRequest, PROVIDER_CHANNEL } from '../src/provider/protocol'

describe('provider protocol', () => {
  it('ignores a parent that is not on the allowlist', () => {
    const ancestors = 'https://dex.example https://explorer.example'
    expect(originAllowed('https://dex.example', ancestors)).toBe(true)
    expect(originAllowed('https://evil.example', ancestors)).toBe(false)
    expect(originAllowed('null', ancestors)).toBe(false)
    expect(parentOrigins("'none'")).toEqual([])
  })

  it('parses the provider methods and rejects anything else', () => {
    expect(parseRequest({ channel: PROVIDER_CHANNEL, id: '1', method: 'getAddresses' })?.method).toBe(
      'getAddresses',
    )
    expect(parseRequest({ channel: PROVIDER_CHANNEL, id: '1', method: 'close' })?.method).toBe('close')
    expect(parseRequest({ channel: PROVIDER_CHANNEL, id: '1', method: 'signMessage' })).toBeUndefined()
    expect(parseRequest({ channel: 'other', id: '1', method: 'signPsbt' })).toBeUndefined()
  })

  it('lists only integer indexes for the wallet address', () => {
    expect(indexesForAddress({ bc1: [0, 2] }, 'bc1')).toEqual([0, 2])
    expect(indexesForAddress({ other: [0] }, 'bc1')).toBeUndefined()
    expect(indexesForAddress({ bc1: [-1] }, 'bc1')).toBeUndefined()
  })

  it('keeps official hostnames out of the code defaults', () => {
    const config = readAppConfig({})
    expect(config.WALLET_ORIGIN).toBe('http://localhost:1033')
    expect(config.DEX_ORIGIN).toBe('http://localhost:1030')
    expect(config.EXPLORER_ORIGIN).toBe('http://localhost:1032')
    expect(config.MARKET_ORIGIN).toBe('http://localhost:1034')
    expect(JSON.stringify(config).includes('bitcoincomputer.io')).toBe(false)
    expect(readAppConfig({ WALLET_ORIGIN: 'https://wallet.example' }).WALLET_ORIGIN).toBe(
      'https://wallet.example',
    )
  })
})
