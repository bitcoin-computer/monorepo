// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@bitcoin-computer/lib', () => ({
  Computer: class {
    static txFromHex() {
      return { outRevs: [] }
    }
  },
}))

vi.mock('@bitcoin-computer/nakamotojs', () => ({
  initEccLib() {},
  networks: { getNetwork: () => ({}) },
  Psbt: class {
    static fromBase64() {
      return { txInputs: [] }
    }
  },
  Transaction: { fromHex: () => ({ ins: [], outs: [], version: 2, locktime: 0 }) },
}))

vi.mock('@bitcoin-computer/secp256k1', () => ({}))

import { ToastHost } from '../src/SnackBar'
import { useWalletSession, WalletSessionProvider } from '../src/provider/WalletSession'
import { CONNECTION_KEY } from '../src/provider/connection'
import { PROVIDER_CHANNEL } from '../src/provider/protocol'
import type { AppConfig } from '../src/provider/app-config'

const config = {
  WALLET_ORIGIN: 'http://localhost:1033',
  DEX_ORIGIN: 'http://localhost:1030',
  EXPLORER_ORIGIN: 'http://localhost:1032',
  MARKET_ORIGIN: 'http://localhost:1034',
  NODE_URL: 'http://127.0.0.1:1031',
  USER_CONTENT_ORIGIN: 'http://127.0.0.1:1040',
  FRAME_ANCESTORS: 'http://localhost:1032',
  CHAIN: 'LTC',
  NETWORK: 'regtest',
} as AppConfig

function Status() {
  const session = useWalletSession()
  return (
    <>
      <p>{session?.connected ? 'connected' : 'Connect wallet'}</p>
      <button type="button" onClick={() => void session?.connect()}>
        Connect
      </button>
      <button type="button" onClick={() => void session?.disconnect()}>
        Disconnect
      </button>
    </>
  )
}

function SignStatus() {
  const session = useWalletSession()
  return (
    <>
      <p>{session?.connected ? 'connected' : 'Connect wallet'}</p>
      <button
        type="button"
        onClick={() => {
          void session?.signPsbt({ psbt: 'cHNidA==' }).catch(() => {})
        }}
      >
        Sign
      </button>
    </>
  )
}

/** The drawer iframe answers getAddresses and stays mounted, as it does after one unlock. */
function armDrawer(frame: HTMLIFrameElement) {
  const source = frame.contentWindow
  if (!source) throw new Error('iframe has no contentWindow')
  const reply = (data: unknown) => {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin: config.WALLET_ORIGIN,
        source,
        data,
      }),
    )
  }
  source.postMessage = (data: unknown) => {
    const body = data as { id?: string; method?: string }
    if (body.method !== 'getAddresses') return
    queueMicrotask(() =>
      reply({
        channel: PROVIDER_CHANNEL,
        id: body.id,
        result: { address: 'ltc1q', publicKey: '02ab' },
      }),
    )
  }
  reply({ channel: PROVIDER_CHANNEL, ready: true })
}

function renderSession() {
  return render(
    <WalletSessionProvider config={config}>
      <Status />
    </WalletSessionProvider>,
  )
}

function stackingOrder(className: string): number {
  const arbitrary = className.match(/z-\[(\d+)\]/)
  if (arbitrary) return Number(arbitrary[1])
  const scale = className.match(/(?:^|\s)z-(\d+)(?:\s|$)/)
  if (scale) return Number(scale[1])
  return 0
}

describe('WalletSession connection', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
  })

  it('stacks the open wallet drawer above snackbars without remounting it', () => {
    render(
      <WalletSessionProvider config={config}>
        <ToastHost
          items={[{ id: 'saved', message: 'Saved', variant: 'success', durationMs: 0 }]}
          onDismiss={() => {}}
        />
        <Status />
      </WalletSessionProvider>,
    )
    const frame = document.querySelector('iframe')
    const toast = screen.getByLabelText('Notifications')
    if (!frame) throw new Error('wallet iframe missing')
    expect(stackingOrder(frame.className)).toBeLessThan(stackingOrder(toast.className))

    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    const scrim = screen.getByRole('button', { name: 'Close wallet' }).parentElement
    if (!scrim) throw new Error('wallet scrim missing')
    expect(stackingOrder(frame.className)).toBeGreaterThan(stackingOrder(toast.className))
    expect(stackingOrder(scrim.className)).toBeGreaterThan(stackingOrder(toast.className))
    expect(document.querySelector('iframe')).toBe(frame)

    fireEvent.click(screen.getByRole('button', { name: 'Close wallet' }))
    expect(document.querySelector('iframe')).toBe(frame)
    expect(stackingOrder(frame.className)).toBeLessThan(stackingOrder(toast.className))
    expect(frame.getAttribute('src')).toBe('http://localhost:1033/drawer')
  })

  it('restores the connection and disconnect clears it', () => {
    localStorage.setItem(
      CONNECTION_KEY,
      JSON.stringify({ address: 'ltc1q', publicKey: '02ab', mnemonic: 'secret words' }),
    )
    const view = renderSession()
    expect(screen.getByText('connected').textContent).toBe('connected')
    expect(localStorage.getItem(CONNECTION_KEY)).toBe(
      JSON.stringify({ address: 'ltc1q', publicKey: '02ab' }),
    )
    expect(sessionStorage.length).toBe(0)
    const frame = document.querySelector('iframe')
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet')
    expect(localStorage.getItem(CONNECTION_KEY)).toBeNull()
    expect(document.querySelector('iframe')).toBe(frame)
    expect(frame?.getAttribute('src')).toBe('http://localhost:1033/drawer')
    view.unmount()

    renderSession()
    expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet')
  })

  it('clears a stored connection when signPsbt finds no inputs for this address', async () => {
    localStorage.setItem(CONNECTION_KEY, JSON.stringify({ address: 'ltc1q', publicKey: '02ab' }))
    render(
      <WalletSessionProvider config={config}>
        <SignStatus />
      </WalletSessionProvider>,
    )
    expect(screen.getByText('connected').textContent).toBe('connected')
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    const source = frame.contentWindow
    if (!source) throw new Error('iframe has no contentWindow')
    source.postMessage = (data: unknown) => {
      const body = data as { id?: string; method?: string }
      if (body.method !== 'signPsbt') return
      queueMicrotask(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: config.WALLET_ORIGIN,
            source,
            data: {
              channel: PROVIDER_CHANNEL,
              id: body.id,
              error: { message: 'No inputs for this address.' },
            },
          }),
        )
      })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Sign' }))
    await waitFor(() =>
      expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet'),
    )
    expect(localStorage.getItem(CONNECTION_KEY)).toBeNull()
  })

  it('connects again after disconnect without reloading the drawer', async () => {
    renderSession()
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    armDrawer(frame)
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(screen.getByText('connected')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }))
    expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet')
    expect(document.querySelector('iframe')).toBe(frame)
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(screen.getByText('connected')).toBeTruthy())
    expect(localStorage.getItem(CONNECTION_KEY)).toBe(
      JSON.stringify({ address: 'ltc1q', publicKey: '02ab' }),
    )
  })

  it('connects when the locked drawer answers without a ready message', async () => {
    renderSession()
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    const source = frame.contentWindow
    if (!source) throw new Error('iframe has no contentWindow')
    const sent: { id?: string; method?: string }[] = []
    source.postMessage = (data: unknown) => {
      sent.push(data as { id?: string; method?: string })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(sent.some((body) => body.method === 'getAddresses')).toBe(true))
    const request = sent.find((body) => body.method === 'getAddresses')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: config.WALLET_ORIGIN,
          source,
          data: {
            channel: PROVIDER_CHANNEL,
            id: request?.id,
            result: { address: 'ltc1q', publicKey: '02ab' },
          },
        }),
      )
    })
    await waitFor(() => expect(screen.getByText('connected')).toBeTruthy())
  })

  it('sends connect again after the drawer restarts', async () => {
    renderSession()
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    const source = frame.contentWindow
    if (!source) throw new Error('iframe has no contentWindow')
    const sent: { id?: string; method?: string }[] = []
    const reply = (data: unknown) => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: config.WALLET_ORIGIN,
          source,
          data,
        }),
      )
    }
    source.postMessage = (data: unknown) => {
      sent.push(data as { id?: string; method?: string })
    }
    fireEvent.click(screen.getByRole('button', { name: 'Connect' }))
    await waitFor(() => expect(sent.some((body) => body.method === 'getAddresses')).toBe(true))
    act(() => reply({ channel: PROVIDER_CHANNEL, ready: false }))
    act(() => reply({ channel: PROVIDER_CHANNEL, ready: true }))
    await waitFor(() =>
      expect(sent.filter((body) => body.method === 'getAddresses').length).toBeGreaterThan(1),
    )
    const last = [...sent].reverse().find((body) => body.method === 'getAddresses')
    act(() => {
      reply({
        channel: PROVIDER_CHANNEL,
        id: last?.id,
        result: { address: 'ltc1q', publicKey: '02ab' },
      })
    })
    await waitFor(() => expect(screen.getByText('connected')).toBeTruthy())
  })

  it('drops a stored connection the wallet no longer has when the page loads', async () => {
    localStorage.setItem(CONNECTION_KEY, JSON.stringify({ address: 'ltc1q', publicKey: '02ab' }))
    renderSession()
    expect(screen.getByText('connected').textContent).toBe('connected')
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    const source = frame.contentWindow
    if (!source) throw new Error('iframe has no contentWindow')
    const sent: { id?: string; method?: string; params?: unknown }[] = []
    source.postMessage = (data: unknown) => {
      sent.push(data as { id?: string; method?: string; params?: unknown })
    }
    // The locked drawer says it is listening, and the check is sent again.
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: config.WALLET_ORIGIN,
          source,
          data: { channel: PROVIDER_CHANNEL, ready: true },
        }),
      )
    })
    await waitFor(() => expect(sent.some((body) => body.method === 'checkConnection')).toBe(true))
    const checks = sent.filter((body) => body.method === 'checkConnection')
    expect(checks[0].params).toEqual({ address: 'ltc1q', publicKey: '02ab' })
    // The drawer stays hidden.
    expect(frame.className).toContain('opacity-0')
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: config.WALLET_ORIGIN,
          source,
          data: {
            channel: PROVIDER_CHANNEL,
            id: checks[checks.length - 1].id,
            result: { matches: false },
          },
        }),
      )
    })
    await waitFor(() =>
      expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet'),
    )
    expect(localStorage.getItem(CONNECTION_KEY)).toBeNull()
  })

  it('keeps a stored connection the wallet still has, and rechecks when the wallet changes', async () => {
    localStorage.setItem(CONNECTION_KEY, JSON.stringify({ address: 'ltc1q', publicKey: '02ab' }))
    renderSession()
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    const source = frame.contentWindow
    if (!source) throw new Error('iframe has no contentWindow')
    const sent: { id?: string; method?: string }[] = []
    const reply = (data: unknown) => {
      window.dispatchEvent(
        new MessageEvent('message', { origin: config.WALLET_ORIGIN, source, data }),
      )
    }
    source.postMessage = (data: unknown) => {
      sent.push(data as { id?: string; method?: string })
    }
    act(() => reply({ channel: PROVIDER_CHANNEL, ready: true }))
    await waitFor(() => expect(sent.some((body) => body.method === 'checkConnection')).toBe(true))
    const first = sent.find((body) => body.method === 'checkConnection')
    act(() => reply({ channel: PROVIDER_CHANNEL, id: first?.id, result: { matches: true } }))
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByText('connected').textContent).toBe('connected')

    // The wallet page replaced the wallet. The drawer says so without an address.
    const before = sent.filter((body) => body.method === 'checkConnection').length
    act(() => reply({ channel: PROVIDER_CHANNEL, vaultChanged: true }))
    await waitFor(() =>
      expect(sent.filter((body) => body.method === 'checkConnection').length).toBe(before + 1),
    )
    const last = [...sent].reverse().find((body) => body.method === 'checkConnection')
    act(() => reply({ channel: PROVIDER_CHANNEL, id: last?.id, result: { matches: false } }))
    await waitFor(() =>
      expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet'),
    )
    expect(localStorage.getItem(CONNECTION_KEY)).toBeNull()
  })

  it('does not ask the wallet anything when the app is not connected', async () => {
    renderSession()
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    const source = frame.contentWindow
    if (!source) throw new Error('iframe has no contentWindow')
    const sent: { method?: string }[] = []
    source.postMessage = (data: unknown) => {
      sent.push(data as { method?: string })
    }
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: config.WALLET_ORIGIN,
          source,
          data: { channel: PROVIDER_CHANNEL, vaultChanged: true },
        }),
      )
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(sent).toEqual([])
  })
})
