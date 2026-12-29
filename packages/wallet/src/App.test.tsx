import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import App from './App'
import { memoryStore, openKeystore } from './keystore'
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

  it('offers create, restore, and a recovery phrase on the wallet page', async () => {
    cleanup()
    window.history.pushState({}, '', '/')
    render(<App config={config} keystore={openKeystore(config, memoryStore())} />)
    expect(await screen.findByRole('button', { name: 'Create a wallet' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Restore a wallet' }))
    expect(screen.getByLabelText('Recovery phrase')).toBeInTheDocument()
  })

  it('does not offer create or restore in the drawer when no wallet is stored', async () => {
    cleanup()
    window.history.pushState({}, '', '/drawer')
    const view = render(<App config={config} keystore={openKeystore(config, memoryStore())} />)
    const link = await screen.findByRole('link', { name: 'Open the wallet' })
    expect(link).toHaveAttribute('href', config.walletOrigin)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    expect(
      screen.getByText(/open the wallet on its own page to create or restore a wallet/i),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Restore wallet' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()
    expect(screen.queryByTestId('recovery-phrase')).not.toBeInTheDocument()
    expect(document.querySelector('textarea')).toBeNull()
    view.unmount()
    window.history.pushState({}, '', '/')
  })

  it('shows the password form after a vault appears, and the own-page link after it is forgotten', async () => {
    window.history.pushState({}, '', '/drawer')
    const store = memoryStore()
    const page = openKeystore(config, store)
    const view = render(<App config={config} keystore={openKeystore(config, store)} />)
    try {
      expect(await screen.findByRole('link', { name: 'Open the wallet' })).toBeInTheDocument()
      await act(async () => {
        await page.createWithPassword(PHRASE, 'secret-password')
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      expect(await screen.findByLabelText(/^Password$/)).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Open the wallet' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()
      expect(screen.queryByTestId('recovery-phrase')).not.toBeInTheDocument()
      expect(document.querySelector('textarea')).toBeNull()
      expect(document.body.textContent?.includes(PHRASE)).toBe(false)

      await act(async () => {
        await page.forget()
        await new Promise((resolve) => setTimeout(resolve, 20))
      })
      const link = await screen.findByRole('link', { name: 'Open the wallet' })
      expect(link).toHaveAttribute('href', config.walletOrigin)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      expect(
        screen.getByText(/open the wallet on its own page to create or restore a wallet/i),
      ).toBeInTheDocument()
      expect(screen.queryByLabelText(/^Password$/)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()
      expect(screen.queryByTestId('recovery-phrase')).not.toBeInTheDocument()
      expect(document.querySelector('textarea')).toBeNull()
    } finally {
      view.unmount()
      window.history.pushState({}, '', '/')
    }
  })

  it('shows the password form again after the drawer forgets the wallet and its own page restores it', async () => {
    window.history.pushState({}, '', '/drawer')
    const store = memoryStore()
    const page = openKeystore(config, store)
    await page.createWithPassword(PHRASE, 'secret-password')
    page.lock()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const view = render(<App config={config} keystore={openKeystore(config, store)} />)
    try {
      expect(await screen.findByLabelText(/^Password$/)).toBeInTheDocument()
      fireEvent.click(screen.getByRole('button', { name: 'Forget this wallet on this device' }))
      const link = await screen.findByRole('link', { name: 'Open the wallet' })
      expect(link).toHaveAttribute('href', config.walletOrigin)
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', 'noopener noreferrer')
      expect(screen.queryByLabelText(/^Password$/)).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()

      await act(async () => {
        await page.createWithPassword(PHRASE, 'secret-password')
        await new Promise((resolve) => setTimeout(resolve, 20))
      })

      expect(await screen.findByLabelText(/^Password$/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Unlock' })).toBeInTheDocument()
      expect(screen.queryByRole('link', { name: 'Open the wallet' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Create a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Restore a wallet' })).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Recovery phrase')).not.toBeInTheDocument()
      expect(screen.queryByTestId('recovery-phrase')).not.toBeInTheDocument()
      expect(document.querySelector('textarea')).toBeNull()
      expect(document.body.textContent?.includes(PHRASE)).toBe(false)
    } finally {
      confirm.mockRestore()
      view.unmount()
      window.history.pushState({}, '', '/')
    }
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
})
