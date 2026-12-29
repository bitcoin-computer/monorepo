import { describe, expect, it } from 'vitest'
import { WalletClient } from '../src/provider/client'
import { CLOSED, PROVIDER_CHANNEL } from '../src/provider/protocol'

function frame() {
  const posted: unknown[] = []
  const source = {
    postMessage(body: unknown) {
      posted.push(body)
    },
  }
  return { posted, source, iframe: { contentWindow: source } as unknown as HTMLIFrameElement }
}

describe('WalletClient', () => {
  it('uses the configured wallet origin', () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    expect(client.drawerUrl()).toBe('https://wallet.example/drawer')
  })

  it('ignores a message from another origin or window', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    const { posted, source, iframe } = frame()
    client.attach(iframe)
    const pending = client.request('getAddresses')
    expect(posted).toHaveLength(1)
    const id = (posted[0] as { id: string }).id
    client.handleMessage({
      origin: 'https://evil.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    client.handleMessage({
      origin: 'https://wallet.example',
      source: {},
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    expect(posted).toHaveLength(1)
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    expect((posted[1] as { id: string }).id).toBe(id)
    client.handleMessage({
      origin: 'https://evil.example',
      source,
      data: { channel: PROVIDER_CHANNEL, id, result: { address: 'no' } },
    } as MessageEvent)
    client.handleMessage({
      origin: 'https://wallet.example',
      source: {},
      data: { channel: PROVIDER_CHANNEL, id, result: { address: 'no' } },
    } as MessageEvent)
    let settled = false
    void pending.then(() => {
      settled = true
    })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(settled).toBe(false)
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, id, result: { address: 'yes' } },
    } as MessageEvent)
    await expect(pending).resolves.toEqual({ address: 'yes' })
  })

  it('keeps the request pending when the frame cannot take a message', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    let open = false
    const posted: { method?: string }[] = []
    const source = {
      postMessage(body: unknown) {
        if (!open) throw new TypeError("Cannot read properties of null (reading '_origin')")
        posted.push(body as { method?: string })
      },
    }
    client.attach({ contentWindow: source } as unknown as HTMLIFrameElement)
    const pending = client.request('getAddresses')
    let state = 'pending'
    void pending.then(
      () => {
        state = 'resolved'
      },
      () => {
        state = 'rejected'
      },
    )
    await Promise.resolve()
    expect(state).toBe('pending')
    expect(posted).toEqual([])
    open = true
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    expect(posted.map((body) => body.method)).toEqual(['getAddresses'])
    client.cancel()
    await expect(pending).rejects.toThrow(CLOSED)
  })

  it('rejects an open signPsbt when the drawer closes', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    const { iframe } = frame()
    client.attach(iframe)
    const pending = client.request('signPsbt', { psbt: 'aa' })
    client.close()
    await expect(pending).rejects.toThrow(CLOSED)
  })

  it('cancel rejects the request, tells the drawer to drop it, and keeps the session', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    const { posted, source, iframe } = frame()
    client.attach(iframe)
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    const pending = client.request('signPsbt', { psbt: 'aa' })
    client.cancel()
    await expect(pending).rejects.toThrow(CLOSED)
    expect(posted.map((body) => (body as { method: string }).method)).toEqual(['signPsbt', 'close'])
    posted.length = 0
    const next = client.request('getAddresses')
    expect((posted[0] as { method: string }).method).toBe('getAddresses')
    const id = (posted[0] as { id: string }).id
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, id, result: { address: 'ltc1q' } },
    } as MessageEvent)
    await expect(next).resolves.toEqual({ address: 'ltc1q' })
  })

  it('sends again after the drawer locks', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    const { posted, source, iframe } = frame()
    client.attach(iframe)
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: false },
    } as MessageEvent)
    const pending = client.request('signPsbt', { psbt: 'aa' })
    expect((posted[0] as { method: string }).method).toBe('signPsbt')
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    expect(posted.map((body) => (body as { method: string }).method)).toEqual(['signPsbt', 'signPsbt'])
    expect((posted[0] as { id: string }).id).toBe((posted[1] as { id: string }).id)
    client.close()
    await expect(pending).rejects.toThrow(CLOSED)
  })

  it('rejects a request that cannot be cloned and does not send it again', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    let calls = 0
    const source = {
      postMessage(body: unknown) {
        calls += 1
        structuredClone(body)
      },
    }
    client.attach({ contentWindow: source } as unknown as HTMLIFrameElement)
    const pending = client.request('signPsbt', { nope: () => 0 })
    await expect(pending).rejects.toMatchObject({ name: 'DataCloneError' })
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    expect(calls).toBe(1)
  })
})
