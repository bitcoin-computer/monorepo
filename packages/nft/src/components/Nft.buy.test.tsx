import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { UtilsProvider } from '@bitcoin-computer/components'

// Record what reaches the chain, and which revision each sale check was given.
const calls: string[] = []
const checkedRevs: (string | undefined)[] = []
// The object the sale in the offer moves, and the NFT's latest revision on each read.
let saleObject = ''
let latestRevs: string[] = []

vi.mock('../constants/modSpecs', () => ({
  VITE_NFT_MOD_SPEC: 'nft-mod',
  VITE_TX_WRAPPER_MOD_SPEC: 'wrapper-mod',
  VITE_SALE_MOD_SPEC: 'sale-mod',
  VITE_PAYMENT_MOD_SPEC: 'payment-mod',
  VITE_WITHDRAW_MOD_SPEC: 'withdraw-mod',
}))

vi.mock('@bitcoin-computer/swap', () => ({
  TxWrapperHelper: class {
    decodeTx = async () => ({ o: saleObject })
  },
  // Behaves as the real check: with a revision, the sale must move exactly that revision.
  SaleHelper: class {
    checkSaleTx = async (tx: { o: string }, opts: { objectRev?: string } = {}) => {
      checkedRevs.push(opts.objectRev)
      if (opts.objectRev !== undefined && tx.o !== opts.objectRev)
        throw new Error('Unexpected object')
      return 100_000_000n
    }
    static finalizeSaleTx = (tx: unknown) => tx
  },
  PaymentMock: class {},
  PaymentHelper: class {
    createPaymentTx = async (satoshis: bigint) => {
      calls.push(`payment ${satoshis}`)
      return { tx: 'payment-tx' }
    }
    getPayment = async () => ({ _rev: 'payment:0' })
  },
}))

const { Buy } = await import('./Nft')

const computer = {
  getChain: () => 'LTC',
  latest: async () => latestRevs.shift() ?? 'nft:latest',
  broadcast: async (tx: unknown) => {
    calls.push('broadcast')
    return typeof tx === 'string' ? tx : 'final-txid'
  },
  fund: async () => {
    calls.push('fund')
  },
  sign: async () => {
    calls.push('sign')
  },
  toScriptPubKey: () => 'script',
}
const nft = { _id: 'nft:id', _rev: 'nft:shown', offerTxRev: 'offer:0' }

// Lets any pending async work in the click handler run to completion.
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)))

function renderBuy() {
  render(
    <UtilsProvider>
      <Buy computer={computer as never} nft={nft as never} setFunctionResult={() => {}} />
    </UtilsProvider>,
  )
}

describe('Buy', () => {
  beforeEach(() => {
    calls.length = 0
    checkedRevs.length = 0
    saleObject = ''
    latestRevs = []
  })

  it('shows the price of a sale of this NFT as it is now', async () => {
    saleObject = 'nft:latest'
    renderBuy()
    expect(await screen.findByText(/Buy for 1/)).toBeInTheDocument()
    expect(checkedRevs).toEqual(['nft:latest'])
  })

  it('shows no price for a sale of another object', async () => {
    saleObject = 'other:0'
    renderBuy()
    expect(await screen.findByText('Failed to fetch price of NFT.')).toBeInTheDocument()
    expect(screen.getByRole('button')).toBeDisabled()
  })

  it('buys a sale of this NFT as it is now', async () => {
    saleObject = 'nft:latest'
    renderBuy()
    await screen.findByText(/Buy for 1/)
    fireEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(calls).toContain('sign'))
    await settle()
    expect(checkedRevs).toEqual(['nft:latest', 'nft:latest'])
    expect(calls).toEqual(['payment 100000000', 'broadcast', 'fund', 'sign', 'broadcast'])
  })

  it('pays nothing when the NFT moved on after the price was shown', async () => {
    // The offer sells the revision the page loaded. By the click the NFT has a newer one.
    saleObject = 'nft:shown'
    latestRevs = ['nft:shown', 'nft:newer']
    renderBuy()
    await screen.findByText(/Buy for 1/)
    fireEvent.click(screen.getByRole('button'))
    expect(await screen.findByText('Unexpected object')).toBeInTheDocument()
    await settle()
    expect(checkedRevs).toEqual(['nft:shown', 'nft:newer'])
    expect(calls).toEqual([])
  })
})
