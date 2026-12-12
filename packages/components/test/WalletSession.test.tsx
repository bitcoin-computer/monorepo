// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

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
      <button type="button" onClick={() => void session?.disconnect()}>
        Disconnect
      </button>
    </>
  )
}

function renderSession() {
  return render(
    <WalletSessionProvider config={config}>
      <Status />
    </WalletSessionProvider>,
  )
}

describe('WalletSession connection', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    sessionStorage.clear()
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

  it('drops a stored connection that does not match the vault', () => {
    localStorage.setItem(CONNECTION_KEY, JSON.stringify({ address: 'ltc1q', publicKey: '02ab' }))
    renderSession()
    expect(screen.getByText('connected').textContent).toBe('connected')
    const frame = document.querySelector('iframe') as HTMLIFrameElement
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: 'http://localhost:1033',
          source: frame.contentWindow,
          data: {
            channel: PROVIDER_CHANNEL,
            account: { address: 'other', publicKey: '03ff', mnemonic: 'secret words' },
          },
        }),
      )
    })
    expect(screen.getByText('Connect wallet').textContent).toBe('Connect wallet')
    expect(localStorage.getItem(CONNECTION_KEY)).toBeNull()
    expect(sessionStorage.length).toBe(0)
  })
})
