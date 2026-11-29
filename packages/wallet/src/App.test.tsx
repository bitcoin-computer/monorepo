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
  dev: true,
}

describe('App', () => {
  it('renders the App component', async () => {
    render(<App config={config} keystore={openKeystore(config, memoryStore())} />)
    expect(screen.getByText(/Bitcoin Computer Wallet/i)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Create a wallet' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Restore a wallet' })).toBeInTheDocument()
  })
})
