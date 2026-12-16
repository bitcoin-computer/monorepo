import { StrictMode, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PROVIDER_CHANNEL } from '@bitcoin-computer/components'
import { DrawerApp } from './DrawerApp'
import type { Keystore, Session } from '../keystore'
import type { WalletConfig } from '../wallet-env'

const ADDRESS = 'vault-address-should-stay'
const PUBLIC_KEY = 'vault-pubkey-should-stay'
const CLOSED = 'The wallet was closed.'

const config: WalletConfig = {
  chain: 'LTC',
  network: 'regtest',
  nodeUrl: 'http://127.0.0.1:1031',
  walletOrigin: 'http://localhost:1033',
  frameAncestors: 'http://localhost:1032',
  connectSrc: '',
  dev: true,
}

const session = {
  address: ADDRESS,
  publicKey: PUBLIC_KEY,
  computer: { getMnemonic: () => '', getPassphrase: () => '' },
} as Session

const keystore = {
  lock() {},
  current: () => null,
  hasVault: async () => true,
  read: async () => ({ address: ADDRESS, publicKey: PUBLIC_KEY }),
  createWithPassword: async () => session,
  createWithPasskey: async () => session,
  unlockWithPassword: async () => session,
  unlockWithPasskey: async () => session,
  forget: async () => {},
} as unknown as Keystore

function captureParent() {
  const replies: unknown[] = []
  const parent = {
    postMessage(body: unknown) {
      replies.push(body)
    },
  }
  const descriptor = Object.getOwnPropertyDescriptor(window, 'parent')
  Object.defineProperty(window, 'parent', { configurable: true, value: parent })
  return {
    replies,
    restore() {
      if (descriptor) Object.defineProperty(window, 'parent', descriptor)
    },
  }
}

function containsSecret(body: unknown): boolean {
  const text = JSON.stringify(body)
  return text.includes(ADDRESS) || text.includes(PUBLIC_KEY)
}

function isClosed(body: unknown): boolean {
  return JSON.stringify(body).includes(CLOSED)
}

describe('DrawerApp', () => {
  afterEach(() => {
    cleanup()
  })

  it('posts nothing containing an address or public key on load', async () => {
    const { replies, restore } = captureParent()
    try {
      render(
        <StrictMode>
          <DrawerApp
            config={config}
            keystore={keystore}
            locked={false}
            session={session}
            onUnlocked={() => {}}
            onLock={() => {}}
          />
        </StrictMode>,
      )
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(replies.some(containsSecret)).toBe(false)
    } finally {
      restore()
    }
  })

  it('keeps a queued signPsbt through a StrictMode remount', async () => {
    const { replies, restore } = captureParent()
    function Harness() {
      const [open, setOpen] = useState(false)
      return (
        <StrictMode>
          <button type="button" onClick={() => setOpen(true)}>
            Show drawer
          </button>
          <DrawerApp
            config={config}
            keystore={keystore}
            locked={!open}
            session={open ? session : null}
            onUnlocked={() => {}}
            onLock={() => {}}
          />
        </StrictMode>
      )
    }
    try {
      render(<Harness />)
      act(() => {
        window.dispatchEvent(
          new MessageEvent('message', {
            origin: 'http://localhost:1032',
            source: window.parent,
            data: {
              channel: PROVIDER_CHANNEL,
              id: '1',
              method: 'signPsbt',
              params: { psbt: 'cHNidA==', signInputs: { [ADDRESS]: [0] } },
            },
          }),
        )
      })
      fireEvent.click(screen.getByRole('button', { name: 'Show drawer' }))
      await act(async () => {
        await Promise.resolve()
        await Promise.resolve()
      })
      expect(replies.some(isClosed)).toBe(false)
    } finally {
      restore()
    }
  })
})
