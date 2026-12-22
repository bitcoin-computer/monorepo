import { parentOrigins } from '@bitcoin-computer/components'
import {
  canonicalPathname,
  configFrom,
  contentSecurityPolicy,
  frameContentSecurityPolicy,
  isDrawerPathname,
  isFramePath,
  isFrameRequest,
  publicConfigScript,
  relyingPartyId,
} from './wallet-env'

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
      walletOrigin: 'https://wallet.bitcoincomputer.io',
      dev: false,
    })
    expect(csp.startsWith("default-src 'none'")).toBe(true)
    expect(csp.split('; ').find((part) => part.startsWith('script-src'))).toBe("script-src 'self'")
    expect(csp).toContain("connect-src 'self' http://127.0.0.1:1031 ws://127.0.0.1:1031")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('dex.bitcoincomputer.io')
    expect(csp).toContain('frame-src https://wallet.bitcoincomputer.io')
    expect(csp).toContain("object-src 'none'")
    expect(csp).not.toContain('unsafe-eval')

    const drawer = contentSecurityPolicy(
      {
        nodeUrl: 'http://127.0.0.1:1031',
        frameAncestors: ancestors,
        walletOrigin: 'https://wallet.bitcoincomputer.io',
        dev: false,
      },
      'drawer',
    )
    expect(drawer).toContain(`frame-ancestors ${ancestors}`)
    expect(drawer).not.toContain('sandbox')
    expect(parentOrigins(ancestors)).toEqual(ancestors.split(' '))

    const dev = contentSecurityPolicy({
      nodeUrl: 'http://127.0.0.1:1031',
      frameAncestors: '',
      dev: true,
    })
    expect(dev).toContain("frame-ancestors 'none'")
    expect(dev).not.toContain('http://localhost:1032')
    const devDrawer = contentSecurityPolicy(
      {
        nodeUrl: 'http://127.0.0.1:1031',
        frameAncestors: '',
        dev: true,
      },
      'drawer',
    )
    expect(devDrawer).toContain('frame-ancestors http://localhost:1032')
    expect(dev.split('; ').find((part) => part.startsWith('script-src'))).toBe(
      "script-src 'self' 'unsafe-inline'",
    )
    expect(dev).not.toContain('unsafe-eval')
    expect(csp).not.toContain('report-uri')
    expect(csp).not.toContain('report-to')
    expect(csp).not.toContain('sandbox')

    const frame = frameContentSecurityPolicy({
      nodeUrl: 'http://127.0.0.1:1031',
      dev: false,
      walletOrigin: 'https://wallet.bitcoincomputer.io',
      frameAncestors: ancestors,
    })
    expect(frame).toContain("script-src 'self' 'unsafe-eval'")
    expect(frame).toContain('sandbox allow-scripts')
    expect(frame).toContain(
      'frame-ancestors https://wallet.bitcoincomputer.io https://dex.bitcoincomputer.io https://explorer.bitcoincomputer.io https://market.bitcoincomputer.io',
    )
    expect(frame).not.toContain('report-uri')
  })

  it('normalizes a trailing slash and rejects an invalid wallet origin', () => {
    const config = configFrom({
      env: { WALLET_ORIGIN: 'https://wallet.example/' },
      pageOrigin: 'http://localhost:1033',
      dev: false,
    })
    expect(config.walletOrigin).toBe('https://wallet.example')
    expect(() =>
      configFrom({
        env: { WALLET_ORIGIN: 'not a url' },
        pageOrigin: 'http://localhost:1033',
        dev: false,
      }),
    ).toThrow('WALLET_ORIGIN is not a valid origin: not a url')
  })

  it('rejects an unknown chain or network and keeps the defaults when unset', () => {
    expect(() =>
      configFrom({ env: { CHAIN: 'xyz' }, pageOrigin: 'http://localhost:1033', dev: true }),
    ).toThrow('Unknown chain XYZ.')
    expect(() =>
      configFrom({ env: { NETWORK: 'Nope' }, pageOrigin: 'http://localhost:1033', dev: false }),
    ).toThrow('Unknown network nope.')
    const prod = configFrom({ env: {}, pageOrigin: 'http://localhost:1033', dev: false })
    expect(prod.chain).toBe('LTC')
    expect(prod.network).toBe('mainnet')
  })

  it('adds a configured connect-src origin and publishes it', () => {
    const config = configFrom({
      env: { CONNECT_SRC: 'https://lists.example/sdn-list.json https://other.example' },
      pageOrigin: 'http://localhost:1033',
      dev: false,
    })
    const connect = contentSecurityPolicy(config)
      .split('; ')
      .find((part) => part.startsWith('connect-src'))
    expect(connect).toContain('https://lists.example')
    expect(connect).toContain('https://other.example')
    expect(connect).not.toContain('sdn-list.json')
    expect(publicConfigScript(config)).toContain(
      '"CONNECT_SRC":"https://lists.example/sdn-list.json https://other.example"',
    )
    const bare = contentSecurityPolicy(
      configFrom({ env: {}, pageOrigin: 'http://localhost:1033', dev: false }),
    )
    expect(bare).not.toContain('lists.example')
  })

  it('refuses a CONNECT_SRC entry that contains a semicolon or comma', () => {
    for (const entry of ['https://example.com;script-src', 'https://example.com,evil.com']) {
      const config = configFrom({
        env: { CONNECT_SRC: entry },
        pageOrigin: 'http://localhost:1033',
        dev: false,
      })
      expect(() => contentSecurityPolicy(config)).toThrow(
        'CONNECT_SRC entry must not contain ";" or ",".',
      )
    }
  })

  it('uses the wallet host as the relying party id', () => {
    expect(relyingPartyId('https://wallet.bitcoincomputer.io')).toBe('wallet.bitcoincomputer.io')
    expect(relyingPartyId('http://localhost:1033')).toBe('localhost')
  })

  it('drops every localhost ancestor when user content is also localhost', () => {
    const ancestors = 'http://localhost:1030 http://localhost:1032 http://localhost:1034'
    const dropped = configFrom({
      env: {
        USER_CONTENT_ORIGIN: 'http://localhost:1036',
        FRAME_ANCESTORS: ancestors,
      },
      pageOrigin: 'http://localhost:1033',
      dev: false,
    })
    expect(dropped.frameAncestors).toBe("'none'")
    const kept = configFrom({
      env: {
        USER_CONTENT_ORIGIN: 'http://127.0.0.1:1040',
        FRAME_ANCESTORS: ancestors,
      },
      pageOrigin: 'http://localhost:1033',
      dev: false,
    })
    expect(kept.frameAncestors).toBe(ancestors)
  })

  it('never lets the user-content origin frame the wallet', () => {
    const config = configFrom({
      env: {
        WALLET_ORIGIN: 'https://wallet.example',
        USER_CONTENT_ORIGIN: 'https://apps.example/sandbox',
        FRAME_ANCESTORS:
          'https://explorer.example https://apps.example https://play.apps.example',
      },
      pageOrigin: 'https://wallet.example',
      dev: false,
    })
    expect(config.frameAncestors).toBe('https://explorer.example')
    expect(config.frameAncestors).not.toContain('apps.example')
    const drawer = contentSecurityPolicy(config, 'drawer')
    expect(drawer).toContain('frame-ancestors https://explorer.example')
    expect(contentSecurityPolicy(config)).toContain("frame-ancestors 'none'")
    expect(drawer).not.toContain('apps.example')
    expect(drawer).not.toContain('unsafe-eval')
    expect(publicConfigScript(config)).not.toContain('USER_CONTENT_ORIGIN')
    expect(parentOrigins(config.frameAncestors)).toEqual(['https://explorer.example'])
  })

  it('rejects FRAME_ANCESTORS entries that are not exact origins', () => {
    for (const entry of [
      '*',
      'https:',
      'https://*.example.com',
      'https://example.com/path',
      'https://example.com?x=1',
      'https://example.com#f',
      "'self'",
    ]) {
      expect(() =>
        configFrom({
          env: { FRAME_ANCESTORS: entry },
          pageOrigin: 'http://localhost:1033',
          dev: false,
        }),
      ).toThrow(`FRAME_ANCESTORS entry is not an exact origin: ${entry}`)
    }
    expect(() =>
      configFrom({
        env: { FRAME_ANCESTORS: 'https://explorer.example *' },
        pageOrigin: 'http://localhost:1033',
        dev: false,
      }),
    ).toThrow('FRAME_ANCESTORS entry is not an exact origin: *')
    expect(() =>
      configFrom({
        env: { FRAME_ANCESTORS: 'https://example.com/path https://explorer.example' },
        pageOrigin: 'http://localhost:1033',
        dev: false,
      }),
    ).toThrow('FRAME_ANCESTORS entry is not an exact origin: https://example.com/path')
  })

  it('accepts exact origins and uses that same list for CSP and postMessage', () => {
    const ancestors = 'https://explorer.example http://localhost:1032 https://example.com:8443'
    const config = configFrom({
      env: { FRAME_ANCESTORS: `${ancestors} https://example.com:443` },
      pageOrigin: 'http://localhost:1033',
      dev: false,
    })
    expect(config.frameAncestors).toBe(`${ancestors} https://example.com`)
    const drawer = contentSecurityPolicy(config, 'drawer')
      .split('; ')
      .find((part) => part.startsWith('frame-ancestors '))
    expect(drawer).toBe(`frame-ancestors ${config.frameAncestors}`)
    expect(parentOrigins(config.frameAncestors)).toEqual(config.frameAncestors.split(' '))
    expect(publicConfigScript(config)).toContain(
      `"FRAME_ANCESTORS":"${config.frameAncestors}"`,
    )
    const frame = frameContentSecurityPolicy({
      nodeUrl: 'http://127.0.0.1:1031',
      dev: false,
      walletOrigin: 'https://wallet.example',
      frameAncestors: config.frameAncestors,
    })
    const frameAncestors = frame
      .split('; ')
      .find((part) => part.startsWith('frame-ancestors '))
      ?.slice('frame-ancestors '.length)
    expect(frameAncestors).toBe(`https://wallet.example ${config.frameAncestors}`)
    expect(parentOrigins(frameAncestors || '')).toEqual((frameAncestors || '').split(' '))
    expect(contentSecurityPolicy(config)).toContain("frame-ancestors 'none'")
  })

  it('canonicalizes frame spellings and rejects malformed percent-encoding', () => {
    for (const spelling of [
      '/frame.html',
      '//frame.html',
      '/%66rame.html',
      '/./frame.html',
      '/foo/../frame.html',
      '/frame.html/.',
      '/frame.html/',
      '/frame.html.',
      '/frame.html..',
      '/FRAME.HTML',
      '/frame.html%2e',
      '/%2e/frame.html',
    ]) {
      expect(canonicalPathname(spelling)).toBe('/frame.html')
      expect(isFramePath(spelling)).toBe(true)
    }
    expect(canonicalPathname('/frame.html/extra')).toBe('/frame.html/extra')
    expect(isFrameRequest('/frame.html/extra')).toBe(true)
    expect(isFramePath('/frame.html/extra')).toBe(true)
    expect(isDrawerPathname(canonicalPathname('/drawer'))).toBe(true)
    expect(isDrawerPathname(canonicalPathname('/drawer/'))).toBe(true)
    expect(isDrawerPathname(canonicalPathname('/%64rawer'))).toBe(true)
    expect(isDrawerPathname(canonicalPathname('/drawer/extra'))).toBe(false)
    expect(isFrameRequest(canonicalPathname('/send'))).toBe(false)
    expect(isDrawerPathname(canonicalPathname('/send'))).toBe(false)
    expect(isFrameRequest(canonicalPathname('/'))).toBe(false)
    for (const spelling of ['/%', '/%zz', '/frame.html%', '/%2', '/%g0', '/frame.html%5c']) {
      expect(() => canonicalPathname(spelling)).toThrow('Bad request URL')
    }
  })
})
