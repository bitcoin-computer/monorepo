import { render, screen } from '@testing-library/react'
import { Computer } from '@bitcoin-computer/lib'
import { assertNotListed, loadList } from '@bitcoin-computer/sdn-screen/browser'
import { WalletGate } from './WalletGate'

vi.mock('@bitcoin-computer/sdn-screen/browser', () => ({
  loadList: vi.fn(),
  assertNotListed: vi.fn(),
}))

function computer(network: string) {
  return {
    getNetwork: () => network,
    getChain: () => 'LTC',
    getAddress: () => 'LtcWalletAddress',
  } as unknown as Computer
}

describe('WalletGate', () => {
  beforeEach(() => {
    vi.mocked(loadList).mockReset()
    vi.mocked(loadList).mockReturnValue(undefined as never)
    vi.mocked(assertNotListed).mockReset()
    vi.mocked(assertNotListed).mockImplementation(() => undefined)
  })

  it('Should block a listed mainnet wallet and show why', async () => {
    vi.mocked(assertNotListed).mockImplementation(() => {
      throw new Error('OFAC SDN: address is listed (LTC)')
    })
    render(
      <WalletGate computer={computer('mainnet')}>
        <p>Wallet is open</p>
      </WalletGate>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'This wallet address is on the OFAC SDN list. Use of this wallet is blocked.',
    )
    expect(screen.queryByText('Wallet is open')).not.toBeInTheDocument()
    expect(assertNotListed).toHaveBeenCalledWith('LtcWalletAddress', 'LTC')
  })

  it('Should open a mainnet wallet that is not listed', async () => {
    render(
      <WalletGate computer={computer('mainnet')}>
        <p>Wallet is open</p>
      </WalletGate>,
    )
    expect(await screen.findByText('Wallet is open')).toBeInTheDocument()
  })

  it.each(['regtest', 'testnet'])('Should open on %s without a sanctions list', (network) => {
    vi.mocked(loadList).mockImplementation(() => {
      throw new Error('OFAC SDN: sanctions list is missing')
    })
    render(
      <WalletGate computer={computer(network)}>
        <p>Wallet is open</p>
      </WalletGate>,
    )
    expect(screen.getByText('Wallet is open')).toBeInTheDocument()
    expect(loadList).not.toHaveBeenCalled()
    expect(assertNotListed).not.toHaveBeenCalled()
  })
})
