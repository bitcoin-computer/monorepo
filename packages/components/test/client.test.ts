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
    expect(posted).toEqual([])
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
    expect(posted).toEqual([])
    client.handleMessage({
      origin: 'https://wallet.example',
      source,
      data: { channel: PROVIDER_CHANNEL, ready: true },
    } as MessageEvent)
    const id = (posted[0] as { id: string }).id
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

  it('rejects an open signPsbt when the drawer closes', async () => {
    const client = new WalletClient({ walletOrigin: 'https://wallet.example' })
    const { iframe } = frame()
    client.attach(iframe)
    const pending = client.request('signPsbt', { psbt: 'aa' })
    client.close()
    await expect(pending).rejects.toThrow(CLOSED)
  })
})
