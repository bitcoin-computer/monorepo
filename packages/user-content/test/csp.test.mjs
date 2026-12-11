import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { userContentCsp, withRefusedEmbedder } from '../src/csp.mjs'

describe('user-content CSP', () => {
  it('limits default, script, and connect sources and does not frame the wallet', () => {
    const csp = userContentCsp({})
    assert.match(csp, /default-src 'none'/)
    assert.match(csp, /script-src 'self' 'unsafe-eval'/)
    assert.match(csp, /connect-src 'none'/)
    assert.match(csp, /frame-src 'none'/)
    assert.match(csp, /form-action 'none'/)
    assert.match(csp, /frame-ancestors \*/)
    assert.equal(csp.includes('navigate-to'), false)
    const script = csp.split('; ').find((part) => part.startsWith('script-src'))
    const connect = csp.split('; ').find((part) => part.startsWith('connect-src'))
    assert.equal(script.includes('*'), false)
    assert.equal(connect.includes('*'), false)
  })

  it('names the host in script-src so an opaque sandbox can load it', () => {
    const csp = userContentCsp({ origin: 'https://apps.example/sandbox' })
    assert.match(csp, /script-src https:\/\/apps\.example 'unsafe-eval'/)
    assert.match(csp, /style-src https:\/\/apps\.example/)
    const script = csp.split('; ').find((part) => part.startsWith('script-src'))
    assert.equal(script.includes('*'), false)
    assert.equal(script.includes("'self'"), false)
  })

  it('drops the wallet origin from an embedder list and then uses no wildcard', () => {
    const csp = userContentCsp({
      embedders: 'https://explorer.example/app https://wallet.example https://market.example',
      walletOrigin: 'https://wallet.example',
    })
    assert.match(csp, /frame-ancestors https:\/\/explorer\.example https:\/\/market\.example/)
    assert.equal(csp.includes('wallet.example'), false)
    assert.equal(csp.includes('*'), false)
    assert.match(csp, /frame-src 'none'/)
  })

  it('writes the refused wallet origin into the sandbox document', () => {
    const html = '<meta name="bc-refuse-embedder" content="" />'
    const next = withRefusedEmbedder(html, 'https://wallet.example/path')
    assert.match(next, /content="https:\/\/wallet\.example"/)
  })
})
