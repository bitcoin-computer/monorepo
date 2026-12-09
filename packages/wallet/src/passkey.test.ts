import { browserPasskey } from './passkey'

function credential(ext: unknown) {
  return {
    rawId: new Uint8Array(16).buffer,
    getClientExtensionResults: () => ext,
  }
}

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

  it('reads the PRF with get() when create() returns none', async () => {
    const secret = new Uint8Array(32).fill(9)
    let reads = 0
    vi.stubGlobal('navigator', {
      credentials: {
        create: async () => credential({ prf: { enabled: true } }),
        get: async () => {
          reads += 1
          return credential({ prf: { results: { first: secret.buffer } } })
        },
      },
    })
    const registered = await browserPasskey().register('localhost', new Uint8Array(32))
    expect(reads).toBe(1)
    expect(registered.prf).toEqual(secret)
  })

  it('keeps the PRF result from create() when it is present', async () => {
    const secret = new Uint8Array(32).fill(4)
    let reads = 0
    vi.stubGlobal('navigator', {
      credentials: {
        create: async () => credential({ prf: { results: { first: secret.buffer } } }),
        get: async () => {
          reads += 1
          return null
        },
      },
    })
    const registered = await browserPasskey().register('localhost', new Uint8Array(32))
    expect(reads).toBe(0)
    expect(registered.prf).toEqual(secret)
  })

  it('does not treat an unrelated capability as PRF support', async () => {
    vi.stubGlobal('PublicKeyCredential', {
      getClientCapabilities: async () => ({ 'extension:credProps': true }),
    })
    expect(await browserPasskey().supported()).toBe(false)
  })
})
