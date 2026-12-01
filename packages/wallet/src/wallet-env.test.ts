import { configFrom, contentSecurityPolicy, relyingPartyId } from './wallet-env'

describe('wallet env', () => {
  it('reads WALLET_ORIGIN and NODE_URL from env and does not require the official host', () => {
    const local = configFrom({ env: {}, pageOrigin: 'http://localhost:1033', dev: true })
    expect(local.walletOrigin).toBe('http://localhost:1033')
    expect(local.nodeUrl).toBe('http://127.0.0.1:1031')
    expect(local.chain).toBe('LTC')
    expect(local.network).toBe('regtest')
    expect(local.frameAncestors).toContain('http://localhost:1032')
    expect(local.walletOrigin.includes('wallet.bitcoincomputer.io')).toBe(false)

    const official = configFrom({
      env: {
        WALLET_ORIGIN: 'https://wallet.bitcoincomputer.io',
        NODE_URL: 'http://127.0.0.1:1031',
        FRAME_ANCESTORS:
          'https://dex.bitcoincomputer.io https://explorer.bitcoincomputer.io https://market.bitcoincomputer.io',
        CHAIN: 'LTC',
        NETWORK: 'mainnet',
      },
      pageOrigin: 'http://localhost:1033',
      dev: false,
    })
    expect(official.walletOrigin).toBe('https://wallet.bitcoincomputer.io')
    expect(official.nodeUrl).toBe('http://127.0.0.1:1031')
    expect(official.network).toBe('mainnet')
    expect(official.frameAncestors).toContain('https://dex.bitcoincomputer.io')
    expect(official.frameAncestors).toContain('https://market.bitcoincomputer.io')
  })

  it('sets a default-deny CSP and a configurable frame-ancestors list', () => {
    const ancestors =
      'https://dex.bitcoincomputer.io https://explorer.bitcoincomputer.io https://market.bitcoincomputer.io'
    const csp = contentSecurityPolicy({
      nodeUrl: 'http://127.0.0.1:1031',
      frameAncestors: ancestors,
      dev: false,
    })
    expect(csp.startsWith("default-src 'none'")).toBe(true)
    expect(csp.split('; ').find((part) => part.startsWith('script-src'))).toBe("script-src 'self'")
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:1031 ws://127.0.0.1:1031")
    expect(csp).toContain(`frame-ancestors ${ancestors}`)
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain('unsafe-eval')

    const dev = contentSecurityPolicy({
      nodeUrl: 'http://127.0.0.1:1031',
      frameAncestors: '',
      dev: true,
    })
    expect(dev).toContain('frame-ancestors http://localhost:1032')
    expect(dev.split('; ').find((part) => part.startsWith('script-src'))).toBe(
      "script-src 'self' 'unsafe-inline'",
    )
    expect(dev).not.toContain('unsafe-eval')
  })

  it('uses the wallet host as the relying party id', () => {
    expect(relyingPartyId('https://wallet.bitcoincomputer.io')).toBe('wallet.bitcoincomputer.io')
    expect(relyingPartyId('http://localhost:1033')).toBe('localhost')
  })
})
