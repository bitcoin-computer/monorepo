import { fireEvent, render, screen } from '@testing-library/react'
import type { Computer } from '@bitcoin-computer/lib'
import App from './App'
import { memoryStore, openKeystore, type Keystore, type Session } from './keystore'
import type { WalletConfig } from './wallet-env'

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'

const config: WalletConfig = {
  chain: 'LTC',
  network: 'regtest',
  nodeUrl: 'http://127.0.0.1:1031',
  walletOrigin: 'http://localhost:1033',
  frameAncestors: 'http://localhost:1032',
  connectSrc: '',
  dev: true,
}

describe('App', () => {
  it('renders the App component', async () => {
    render(<App config={config} keystore={openKeystore(config, memoryStore())} />)
    expect(screen.getByText(/Bitcoin Computer Wallet/i)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Create a wallet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore a wallet' })).toBeInTheDocument()
  })

  it('ignores a legacy plaintext BIP_39_KEY', async () => {
    const phrase =
      'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
    localStorage.setItem('BIP_39_KEY', phrase)
    const getItem = vi.spyOn(Storage.prototype, 'getItem')
    render(<App config={config} keystore={openKeystore(config, memoryStore())} />)
    expect(await screen.findByRole('button', { name: 'Create a wallet' })).toBeInTheDocument()
    expect(getItem.mock.calls.some((call) => call[0] === 'BIP_39_KEY')).toBe(false)
    expect(document.body.textContent?.includes(phrase)).toBe(false)
    getItem.mockRestore()
    localStorage.removeItem('BIP_39_KEY')
  })

  it('shows the 404 page for /assets and /objects/x after unlock', async () => {
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    await keystore.createWithPassword(PHRASE, 'secret-password')
    keystore.lock()

    for (const path of ['/assets', '/objects/x']) {
      window.history.pushState({}, '', path)
      const view = render(<App config={config} keystore={openKeystore(config, store)} />)
      fireEvent.change(await screen.findByLabelText(/^Password$/), {
        target: { value: 'secret-password' },
      })
      fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
      expect(await screen.findByText('404', {}, { timeout: 5000 })).toBeInTheDocument()
      expect(screen.getByText(/can't find that page/i)).toBeInTheDocument()
      view.unmount()
    }

    window.history.pushState({}, '', '/')
  })

  it('locks the drawer and asks for the password again', async () => {
    window.history.pushState({}, '', '/drawer')
    const store = memoryStore()
    const keystore = openKeystore(config, store)
    await keystore.createWithPassword(PHRASE, 'secret-password')
    keystore.lock()
    const view = render(<App config={config} keystore={openKeystore(config, store)} />)
    fireEvent.change(await screen.findByLabelText(/^Password$/), {
      target: { value: 'secret-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Lock' }))
    expect(await screen.findByLabelText(/^Password$/)).toBeInTheDocument()
    expect(localStorage.getItem('bc-wallet-connection')).toBeNull()
    expect(sessionStorage.length).toBe(0)
    expect(document.body.textContent?.includes(PHRASE)).toBe(false)
    view.unmount()
    window.history.pushState({}, '', '/')
  })

  function visit(pathname: string) {
    window.history.pushState({}, '', `${window.location.origin}${pathname}`)
  }

  function lockedKeystore(): Keystore {
    const computer = {
      getAddress: () => 'ltc1-drawer-spelling',
      getBalance: async () => ({ balance: 0n }),
      getChain: () => 'LTC',
      getNetwork: () => 'regtest',
      listTxs: async () => ({ sentTxs: [], receivedTxs: [] }),
      faucet: async () => {},
    } as unknown as Computer
    const session = {
      address: 'ltc1-drawer-spelling',
      publicKey: '02drawer',
      computer,
    } as Session
    return {
      lock() {},
      current: () => null,
      hasVault: async () => true,
      read: async () => ({ address: session.address, publicKey: session.publicKey }),
      createWithPassword: async () => session,
      createWithPasskey: async () => session,
      unlockWithPassword: async () => session,
      unlockWithPasskey: async () => session,
      forget: async () => {},
    } as unknown as Keystore
  }

  async function unlock() {
    fireEvent.change(await screen.findByLabelText(/^Password$/), {
      target: { value: 'secret-password' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }))
  }

  async function show(pathname: string) {
    visit(pathname)
    let view: ReturnType<typeof render> | undefined
    try {
      view = render(<App config={config} keystore={lockedKeystore()} />)
      await unlock()
      return view
    } catch (error) {
      view?.unmount()
      const message = error instanceof Error ? error.message : String(error)
      throw new Error(`${pathname} (location ${window.location.pathname}): ${message}`)
    }
  }

  it('shows the drawer for every spelling that normalizes to /drawer', async () => {
    const spellings = [
      '/drawer',
      '/drawer/',
      '/%64rawer',
      '//drawer',
      '/./drawer',
      '/foo/../drawer',
      '/drawer/.',
      '/drawer%2f',
      '/%64rawer/',
      '/%2e/drawer',
    ]
    try {
      for (const spelling of spellings) {
        const view = await show(spelling)
        try {
          expect(
            await screen.findByText('Waiting for a request.'),
            spelling,
          ).toBeInTheDocument()
          expect(screen.queryByRole('link', { name: 'Send', hidden: true }), spelling).toBeNull()
          expect(screen.queryByText('ltc1-drawer-spelling'), spelling).toBeNull()
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(`${spelling} (location ${window.location.pathname}): ${message}`)
        } finally {
          view.unmount()
        }
      }
    } finally {
      window.history.pushState({}, '', '/')
    }
  })

  it('shows the wallet page for paths that do not normalize to /drawer', async () => {
    const spellings = [
      '/',
      '/send',
      '/drawer/extra',
      '/%64rawer/extra',
      '/drawers',
      '/DRAWER',
      '/%',
      '/%zz',
      '/drawer/../send',
    ]
    try {
      for (const spelling of spellings) {
        const view = await show(spelling)
        try {
          expect(screen.queryByText('Waiting for a request.'), spelling).toBeNull()
          expect(
            await screen.findByRole('link', { name: 'Send', hidden: true }),
            spelling,
          ).toBeInTheDocument()
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          throw new Error(`${spelling} (location ${window.location.pathname}): ${message}`)
        } finally {
          view.unmount()
        }
      }
    } finally {
      window.history.pushState({}, '', '/')
    }
  })
})
