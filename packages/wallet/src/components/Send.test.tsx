import { fireEvent, render, screen } from '@testing-library/react'
import { UtilsContext } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { assertNotListed, loadList } from '@bitcoin-computer/sdn-screen/browser'
import { MemoryRouter } from 'react-router-dom'
import { SendForm } from './Send'

vi.mock('@bitcoin-computer/sdn-screen/browser', () => ({
  loadList: vi.fn(),
  assertNotListed: vi.fn(),
}))

function renderForm(fee: string, network = 'mainnet') {
  const computer = {
    getChain: () => 'LTC',
    getNetwork: () => network,
    setFee: vi.fn(),
    send: vi.fn().mockResolvedValue('ab'.repeat(32)),
  }
  render(
    <MemoryRouter>
      <UtilsContext.UtilsProvider>
        <SendForm computer={computer as unknown as Computer} />
      </UtilsContext.UtilsProvider>
    </MemoryRouter>,
  )
  fireEvent.change(screen.getByLabelText('Recipient address'), { target: { value: 'mfWx' } })
  fireEvent.change(screen.getByLabelText(/^Amount$/), { target: { value: '0.1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Fee rate' }))
  fireEvent.change(screen.getByLabelText(/Fee/), { target: { value: fee } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
  return computer
}

async function confirmSend() {
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm send' }))
}

describe('SendForm fee', () => {
  beforeEach(() => {
    vi.mocked(loadList).mockReset()
    vi.mocked(loadList).mockReturnValue({} as never)
    vi.mocked(assertNotListed).mockReset()
    vi.mocked(assertNotListed).mockImplementation(() => undefined)
  })

  it.each(['abc', '', '0', '-1', 'Infinity', '1e3', '1E6', '0x10', '1000000', '  ', '+2'])(
    'Should reject the fee %j without changing the computer fee or sending',
    async (fee) => {
      const computer = renderForm(fee)
      expect(await screen.findByRole('alert')).toHaveTextContent(/fee/i)
      expect(computer.setFee).not.toHaveBeenCalled()
      expect(computer.send).not.toHaveBeenCalled()
    },
  )

  it('Should name the cap when the rate is too high', async () => {
    const computer = renderForm('10001')
    expect(await screen.findByRole('alert')).toHaveTextContent('at most 10000')
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.send).not.toHaveBeenCalled()
  })

  it.each(['2.5', '0.001', '10000'])('Should send with fee %j', async (fee) => {
    const computer = renderForm(fee)
    expect(computer.send).not.toHaveBeenCalled()
    expect(computer.setFee).not.toHaveBeenCalled()
    await confirmSend()
    await vi.waitFor(() => expect(computer.send).toHaveBeenCalled())
    expect(computer.setFee).toHaveBeenCalledWith(Number(fee))
  })

  it('shows the recipient, amount, and network before sending', async () => {
    const computer = renderForm('2')
    expect(computer.send).not.toHaveBeenCalled()
    const review = await screen.findByRole('region', { name: 'Confirm send' })
    expect(review).toHaveTextContent('mfWx')
    expect(review).toHaveTextContent('0.1')
    expect(review).toHaveTextContent(/mainnet/i)
    expect(review).toHaveTextContent('2 satoshis per byte')
    fireEvent.click(screen.getByRole('button', { name: 'Back' }))
    expect(computer.send).not.toHaveBeenCalled()
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(screen.getByLabelText('Recipient address')).toHaveValue('mfWx')
  })

  it('Should refuse a listed recipient before sending', async () => {
    vi.mocked(assertNotListed).mockImplementation(() => {
      throw new Error('OFAC SDN: address is listed (LTC)')
    })
    const computer = renderForm('2')
    expect(await screen.findByRole('alert')).toHaveTextContent('address is listed')
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.send).not.toHaveBeenCalled()
  })

  it('Should refuse the send when the sanctions list is stale or missing', async () => {
    vi.mocked(loadList).mockImplementation(() => {
      throw new Error('OFAC SDN: sanctions list is stale')
    })
    const computer = renderForm('2')
    expect(await screen.findByRole('alert')).toHaveTextContent('sanctions list is stale')
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.send).not.toHaveBeenCalled()
  })

  it.each(['regtest', 'testnet'])(
    'Should send on %s without a sanctions list',
    async (network) => {
      vi.mocked(loadList).mockImplementation(() => {
        throw new Error('OFAC SDN: sanctions list is missing')
      })
      const computer = renderForm('2', network)
      await confirmSend()
      await vi.waitFor(() => expect(computer.send).toHaveBeenCalled())
      expect(loadList).not.toHaveBeenCalled()
      expect(assertNotListed).not.toHaveBeenCalled()
    },
  )
})
