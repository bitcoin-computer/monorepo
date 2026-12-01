import { browserPasskey } from './passkey'

describe('passkey support', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reports support when the browser says extension:prf', async () => {
    vi.stubGlobal('PublicKeyCredential', {
      getClientCapabilities: async () => ({ 'extension:prf': true }),
    })
    expect(await browserPasskey().supported()).toBe(true)
  })

  it('does not treat an unrelated capability as PRF support', async () => {
    vi.stubGlobal('PublicKeyCredential', {
      getClientCapabilities: async () => ({ 'extension:credProps': true }),
    })
    expect(await browserPasskey().supported()).toBe(false)
  })
})
