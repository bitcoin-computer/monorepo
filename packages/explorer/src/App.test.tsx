import { fireEvent, render, screen } from '@testing-library/react'
import App from './App'

beforeAll(() => {
  class IntersectionObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  }
  vi.stubGlobal('IntersectionObserver', IntersectionObserverMock)
})

describe('App', () => {
  it('renders the App component', () => {
    render(<App />)
  })

  it('opens the configured wallet origin', async () => {
    ;(window as unknown as { __BC_APP_CONFIG__?: Record<string, string> }).__BC_APP_CONFIG__ = {
      WALLET_ORIGIN: 'https://wallet.example',
    }
    render(<App />)
    const [button] = await screen.findAllByRole('button', { name: 'Connect wallet' })
    fireEvent.click(button)
    expect(await screen.findByTitle('Wallet')).toHaveAttribute('src', 'https://wallet.example/drawer')
    delete (window as unknown as { __BC_APP_CONFIG__?: Record<string, string> }).__BC_APP_CONFIG__
  })
})
