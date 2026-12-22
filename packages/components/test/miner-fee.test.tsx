// @vitest-environment jsdom
vi.mock('@bitcoin-computer/lib', () => ({ Computer: class {} }))
vi.mock('@bitcoin-computer/nakamotojs', () => ({}))
import { describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react'
import { afterEach } from 'vitest'
import { ComputerContext } from '../src/ComputerContext'
import {
  MinerFeeField,
  MinerFeeProvider,
  estimateMinerFee,
  readMinerFee,
  useApplyMinerFee,
} from '../src/common/minerFee'

afterEach(cleanup)

function fakeComputer(rpc: (method: string, params: string) => Promise<unknown>) {
  return { rpc: vi.fn(rpc), setFee: vi.fn() }
}

function Apply({
  computer,
  onResult,
}: {
  computer: { setFee(fee: number): void }
  onResult: (ok: boolean) => void
}) {
  const apply = useApplyMinerFee()
  return <button onClick={() => onResult(apply(computer))}>build</button>
}

function renderApp(
  computer: ReturnType<typeof fakeComputer>,
  onResult: (ok: boolean) => void = () => {},
) {
  return render(
    <ComputerContext.Provider value={computer as never}>
      <MinerFeeProvider>
        <MinerFeeField />
        <Apply computer={computer} onResult={onResult} />
      </MinerFeeProvider>
    </ComputerContext.Provider>,
  )
}

describe('estimateMinerFee', () => {
  it('converts the node feerate (coins per 1000 bytes) to satoshis per byte', async () => {
    const computer = fakeComputer(async () => ({ feerate: 0.00002123, blocks: 6 }))
    expect(await estimateMinerFee(computer)).toBe(3)
    expect(computer.rpc).toHaveBeenCalledWith('estimatesmartfee', '6 economical')
  })

  it('returns null when the node has no estimate or the call fails', async () => {
    expect(
      await estimateMinerFee(fakeComputer(async () => ({ errors: ['Insufficient data'] }))),
    ).toBeNull()
    expect(
      await estimateMinerFee(
        fakeComputer(async () => {
          throw new Error('Method is not allowed')
        }),
      ),
    ).toBeNull()
  })
})

describe('readMinerFee', () => {
  it('accepts plain positive whole numbers and rejects the rest', () => {
    expect(readMinerFee('2')).toBe(2)
    expect(readMinerFee('10000')).toBe(10000)
    expect(readMinerFee('1.5')).toBeNull()
    expect(readMinerFee('0.5')).toBeNull()
    expect(readMinerFee('12.25')).toBeNull()
    expect(readMinerFee('1.0')).toBeNull()
    expect(readMinerFee('')).toBeNull()
    expect(readMinerFee('0')).toBeNull()
    expect(readMinerFee('1e3')).toBeNull()
    expect(readMinerFee('20000')).toBeNull()
  })
})

describe('miner-fee field', () => {
  it('is pre-filled from the connected node and applied with setFee', async () => {
    const computer = fakeComputer(async () => ({ feerate: 0.00002 }))
    const results: boolean[] = []
    renderApp(computer, (ok) => results.push(ok))
    await waitFor(() =>
      expect((screen.getByLabelText('Miner fee (sat/byte)') as HTMLInputElement).value).toBe('2'),
    )
    expect(screen.getByTestId('miner-fee-source').textContent).toContain(
      'Estimate from the connected node',
    )
    expect(screen.getByText('Whole number of satoshis per byte.')).toBeTruthy()
    fireEvent.click(screen.getByText('build'))
    expect(results).toEqual([true])
    expect(computer.setFee).toHaveBeenCalledWith(2)
  })

  it('uses the value the user entered', async () => {
    const computer = fakeComputer(async () => ({ feerate: 0.00002 }))
    renderApp(computer)
    await waitFor(() =>
      expect((screen.getByLabelText('Miner fee (sat/byte)') as HTMLInputElement).value).toBe('2'),
    )
    fireEvent.change(screen.getByLabelText('Miner fee (sat/byte)'), { target: { value: '5' } })
    expect(screen.getByTestId('miner-fee-source').textContent).toContain('Entered by you')
    fireEvent.click(screen.getByText('build'))
    expect(computer.setFee).toHaveBeenCalledWith(5)
  })

  it('with no estimate, does not build until the user enters a rate', async () => {
    const computer = fakeComputer(async () => ({ errors: ['Insufficient data'] }))
    const results: boolean[] = []
    renderApp(computer, (ok) => results.push(ok))
    await waitFor(() =>
      expect(screen.getByTestId('miner-fee-source').textContent).toContain('No estimate available'),
    )
    fireEvent.click(screen.getByText('build'))
    expect(results).toEqual([false])
    expect(computer.setFee).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Miner fee (sat/byte)'), { target: { value: '4' } })
    fireEvent.click(screen.getByText('build'))
    expect(results).toEqual([false, true])
    expect(computer.setFee).toHaveBeenCalledWith(4)
  })

  it('does not apply a decimal rate', async () => {
    const computer = fakeComputer(async () => ({ errors: ['Insufficient data'] }))
    const results: boolean[] = []
    renderApp(computer, (ok) => results.push(ok))
    await waitFor(() =>
      expect(screen.getByTestId('miner-fee-source').textContent).toContain('No estimate available'),
    )
    fireEvent.change(screen.getByLabelText('Miner fee (sat/byte)'), { target: { value: '1.5' } })
    fireEvent.click(screen.getByText('build'))
    expect(results).toEqual([false])
    expect(computer.setFee).not.toHaveBeenCalled()
  })
})
