import { render, screen } from '@testing-library/react'
import App from './App'
import { memoryStore, openKeystore } from './keystore'
import type { WalletConfig } from './wallet-env'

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
})
