import { describe, expect, it } from 'vitest'
import { configFromEnv as fromJs, publicAppConfigScript as scriptJs } from '../app-config.mjs'
import { configFromEnv as fromTs, publicAppConfigScript as scriptTs } from '../src/provider/app-config'

describe('app config copies', () => {
  it('keeps the mounted file and the browser module on the same origins', () => {
    const samples = [
      {},
      { WALLET_ORIGIN: 'https://wallet.example/', VITE_URL: 'http://node.example' },
      { VITE_CHAIN: 'BTC', VITE_NETWORK: 'testnet', NODE_URL: '  ' },
    ]
    for (const env of samples) {
      const js = fromJs(env)
      const ts = fromTs(env)
      expect(ts).toEqual(js)
      expect(scriptTs(ts)).toBe(scriptJs(js))
    }
    expect(JSON.stringify(fromTs({})).includes('bitcoincomputer.io')).toBe(false)
    expect(fromTs({}).USER_CONTENT_ORIGIN).toBe('http://127.0.0.1:1040')
    expect(fromJs({}).USER_CONTENT_ORIGIN).toBe('http://127.0.0.1:1040')
    expect(fromTs({ WALLET_ORIGIN: 'https://wallet.example/drawer' }).WALLET_ORIGIN).toBe(
      'https://wallet.example',
    )
    expect(() => fromTs({ WALLET_ORIGIN: 'not a url' })).toThrow(
      'WALLET_ORIGIN is not a valid origin: not a url',
    )
    expect(() => fromJs({ WALLET_ORIGIN: 'not a url' })).toThrow(
      'WALLET_ORIGIN is not a valid origin: not a url',
    )
  })
})