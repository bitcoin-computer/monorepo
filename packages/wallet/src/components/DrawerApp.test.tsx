import { StrictMode, useState } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PROVIDER_CHANNEL } from '@bitcoin-computer/components'
import { DrawerApp } from './DrawerApp'
import { VAULT_CHANNEL, type Keystore, type Session } from '../keystore'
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

  function askCheck(params: unknown, origin = 'http://localhost:1032') {
    window.dispatchEvent(
      new MessageEvent('message', {
        origin,
        source: window.parent,
        data: { channel: PROVIDER_CHANNEL, id: 'check-1', method: 'checkConnection', params },
      }),
    )
  }

  async function settle() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
  }

  it('answers checkConnection while locked with only whether the pair matches', async () => {
    const { replies, restore } = captureParent()
    try {
      render(
        <DrawerApp
          config={config}
          keystore={keystore}
          locked={true}
          session={null}
          onUnlocked={() => {}}
          onLock={() => {}}
        />,
      )
      await settle()
      // The locked drawer says it is listening.
      expect(replies).toContainEqual({ channel: PROVIDER_CHANNEL, ready: true })
      askCheck({ address: ADDRESS, publicKey: PUBLIC_KEY })
      await settle()
      expect(replies).toContainEqual({
        channel: PROVIDER_CHANNEL,
        id: 'check-1',
        result: { matches: true },
      })
      askCheck({ address: 'another-address', publicKey: 'another-key' })
      await settle()
      expect(replies).toContainEqual({
        channel: PROVIDER_CHANNEL,
        id: 'check-1',
        result: { matches: false },
      })
      expect(replies.some(containsSecret)).toBe(false)
    } finally {
      restore()
    }
  })

  it('does not answer checkConnection from an origin that is not allowed', async () => {
    const { replies, restore } = captureParent()
    try {
      render(
        <DrawerApp
          config={config}
          keystore={keystore}
          locked={true}
          session={null}
          onUnlocked={() => {}}
          onLock={() => {}}
        />,
      )
      await settle()
      askCheck({ address: ADDRESS, publicKey: PUBLIC_KEY }, 'http://localhost:9999')
      await settle()
      expect(replies.some((body) => JSON.stringify(body).includes('matches'))).toBe(false)
    } finally {
      restore()
    }
  })

  it('tells the app the wallet changed, and locks a session of the replaced wallet', async () => {
    const { replies, restore } = captureParent()
    const locks: number[] = []
    const replaced = {
      ...keystore,
      read: async () => ({ address: 'new-address', publicKey: 'new-key' }),
    } as unknown as Keystore
    try {
      render(
        <DrawerApp
          config={config}
          keystore={replaced}
          locked={false}
          session={session}
          onUnlocked={() => {}}
          onLock={() => locks.push(1)}
        />,
      )
      await settle()
      const other = new BroadcastChannel(VAULT_CHANNEL)
      other.postMessage('changed')
      await settle()
      other.close()
      expect(replies).toContainEqual({ channel: PROVIDER_CHANNEL, vaultChanged: true })
      expect(replies.some(containsSecret)).toBe(false)
      expect(locks.length).toBeGreaterThan(0)
    } finally {
      restore()
    }
  })

  it('keeps the session when the wallet changes to the same wallet', async () => {
    const { restore } = captureParent()
    const locks: number[] = []
    try {
      render(
        <DrawerApp
          config={config}
          keystore={keystore}
          locked={false}
          session={session}
          onUnlocked={() => {}}
          onLock={() => locks.push(1)}
        />,
      )
      await settle()
      const other = new BroadcastChannel(VAULT_CHANNEL)
      other.postMessage('changed')
      await settle()
      other.close()
      expect(locks.length).toBe(0)
    } finally {
      restore()
    }
  })

  it('fits the drawer to the window so a tall card scrolls inside it', () => {
    const { restore } = captureParent()
    try {
      render(
        <DrawerApp
          config={config}
          keystore={keystore}
          locked={false}
          session={session}
          onUnlocked={() => {}}
          onLock={() => {}}
        />,
      )
      const shell = screen.getByTestId('drawer-shell')
      expect(shell.className).toContain('h-screen')
      expect(shell.className).toContain('overflow-hidden')
      expect(shell.className).toContain('flex-col')
      expect(shell.className).not.toContain('min-h-screen')
    } finally {
      restore()
    }
  })
})
