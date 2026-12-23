import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import {
  ComputerContext,
  MINER_FEE_REQUIRED,
  MinerFeeField,
  MinerFeeProvider,
  UtilsProvider,
} from '@bitcoin-computer/components'
import { PlaygroundResult } from './types'
import { usePlaygroundEncode } from './usePlaygroundEncode'

function fakeComputer() {
  return {
    rpc: vi.fn(async () => ({ errors: ['Insufficient data'] })),
    setFee: vi.fn(),
    encode: vi.fn(async () => ({
      tx: { toHex: () => 'abcd' },
      effect: { res: { n: 1 }, env: {} },
    })),
    getPrivateKey: () => 'secret',
    broadcast: vi.fn(async () => 'txid'),
  }
}

function Harness({ onResult }: { onResult: (result: PlaygroundResult) => void }) {
  const { handlePreview, handleBroadcast, effectPreview } = usePlaygroundEncode({
    exampleSource: 'class Counter {}',
    disabled: false,
    reportResult: onResult,
    buildEncode: ({ fund, sign }) => ({ exp: 'new Counter()', fund, sign }),
  })
  return (
    <>
      <button type="button" onClick={handlePreview}>
        preview
      </button>
      <button type="button" onClick={handleBroadcast}>
        broadcast
      </button>
      <p data-testid="preview-note">{effectPreview?.note ?? ''}</p>
    </>
  )
}

function renderHarness(
  computer: ReturnType<typeof fakeComputer>,
  onResult: (result: PlaygroundResult) => void = () => {},
) {
  return render(
    <ComputerContext.Provider value={computer as never}>
      <UtilsProvider>
        <MinerFeeProvider>
          <MinerFeeField />
          <Harness onResult={onResult} />
        </MinerFeeProvider>
      </UtilsProvider>
    </ComputerContext.Provider>,
  )
}

async function settleFee() {
  await waitFor(() =>
    expect(screen.getByTestId('miner-fee-source').textContent).toContain('No estimate available'),
  )
}

describe('playground encode miner fee', () => {
  it('previews without a fee', async () => {
    const computer = fakeComputer()
    const results: PlaygroundResult[] = []
    renderHarness(computer, (result) => results.push(result))
    await settleFee()
    fireEvent.click(screen.getByRole('button', { name: 'preview' }))
    await waitFor(() =>
      expect(screen.getByTestId('preview-note').textContent).toContain(
        'Encoded without funding or signing',
      ),
    )
    expect(results).toEqual([])
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.encode).toHaveBeenCalledWith({
      exp: 'new Counter()',
      fund: false,
      sign: false,
    })
  })

  it('does not broadcast without a fee', async () => {
    const computer = fakeComputer()
    const results: PlaygroundResult[] = []
    renderHarness(computer, (result) => results.push(result))
    await settleFee()
    fireEvent.click(screen.getByRole('button', { name: 'broadcast' }))
    expect(results.map((result) => result.data)).toEqual([MINER_FEE_REQUIRED])
    expect(computer.encode).not.toHaveBeenCalled()
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.broadcast).not.toHaveBeenCalled()
  })

  it('funds a broadcast once a whole-number fee is entered', async () => {
    const computer = fakeComputer()
    renderHarness(computer)
    await settleFee()
    fireEvent.change(screen.getByLabelText('Miner fee (sat/byte)'), { target: { value: '4' } })
    fireEvent.click(screen.getByRole('button', { name: 'broadcast' }))
    await waitFor(() => expect(computer.broadcast).toHaveBeenCalled())
    expect(computer.setFee).toHaveBeenCalledWith(4)
    expect(computer.encode).toHaveBeenCalledWith({
      exp: 'new Counter()',
      fund: true,
      sign: true,
    })
  })
})
