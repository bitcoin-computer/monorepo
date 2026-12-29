import { screen, render } from '@testing-library/react'

vi.mock('./constants/modSpecs', () => ({
  VITE_NFT_MOD_SPEC: 'nft-mod',
  VITE_TX_WRAPPER_MOD_SPEC: 'wrapper-mod',
  VITE_SALE_MOD_SPEC: 'sale-mod',
  VITE_PAYMENT_MOD_SPEC: 'payment-mod',
  VITE_WITHDRAW_MOD_SPEC: 'withdraw-mod',
}))

const { default: App } = await import('./App')

describe('App', () => {
  it('renders the App component', () => {
    render(<App />)
    const linkElement = screen.getByText(/Bitcoin Computer NFT/i)
    expect(linkElement).toBeInTheDocument()
  })
})
