// @vitest-environment jsdom
vi.mock('@bitcoin-computer/lib', () => ({ Computer: class {} }))
vi.mock('@bitcoin-computer/nakamotojs', () => ({}))
vi.mock('@bitcoin-computer/secp256k1', () => ({}))
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { ComputerContext } from '../src/ComputerContext'
import { UtilsProvider } from '../src/UtilsContext'
import { MINER_FEE_REQUIRED, MinerFeeField, MinerFeeProvider } from '../src/common/minerFee'
import { SmartObjectFunction } from '../src/SmartObjectFunction'

afterEach(cleanup)

class Counter {
  _id = 'counter'
  _rev = `${'ab'.repeat(32)}:0`
  n = 1
  read() {
    return this.n
  }
  inc() {
    this.n += 1
  }
}

type Encoded = {
  tx: { toHex(): string; txId: string } | null
  effect: { res: unknown }
}

function fakeComputer(encoded: Encoded, watchOnly = false) {
  return {
    rpc: vi.fn(async () => ({ errors: ['Insufficient data'] })),
    setFee: vi.fn(),
    encode: vi.fn(async () => encoded),
    getPrivateKey: watchOnly
      ? () => {
          throw new Error('watch only')
        }
      : () => 'secret',
    broadcast: vi.fn(async () => {}),
    waitForIndexed: vi.fn(async () => {}),
    latest: vi.fn(async () => `${'ab'.repeat(32)}:0`),
    getAddress: () => 'addr',
    getPublicKey: () => 'pk',
    getChain: () => 'LTC',
    getNetwork: () => 'regtest',
    getUrl: () => 'http://localhost',
  }
}

function renderCall(computer: ReturnType<typeof fakeComputer>, funcName: string) {
  render(
    <ComputerContext.Provider value={computer as never}>
      <UtilsProvider>
        <MemoryRouter>
          <MinerFeeProvider>
            <MinerFeeField />
            <SmartObjectFunction
              smartObject={new Counter()}
              functionsExist
              options={['string', 'number']}
              funcName={funcName}
            />
          </MinerFeeProvider>
        </MemoryRouter>
      </UtilsProvider>
    </ComputerContext.Provider>,
  )
}

async function settleFee() {
  await waitFor(() =>
    expect(screen.getByTestId('miner-fee-source').textContent).toContain('No estimate available'),
  )
}

describe('method calls without a miner fee', () => {
  it('previews without a fee', async () => {
    const computer = fakeComputer({
      tx: { toHex: () => 'abcd', txId: 'txid' },
      effect: { res: { n: 2 } },
    })
    renderCall(computer, 'inc')
    await settleFee()
    fireEvent.click(screen.getByRole('button', { name: 'Preview effect' }))
    await waitFor(() =>
      expect(
        screen.getByText('Encoded without funding or signing. Nothing was broadcast.'),
      ).toBeTruthy(),
    )
    expect(screen.queryByText(MINER_FEE_REQUIRED)).toBeNull()
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.encode).toHaveBeenCalledWith(
      expect.objectContaining({ exp: 'smartObject.inc()', fund: false, sign: false }),
    )
  })

  it('shows a read-only call without a fee', async () => {
    const computer = fakeComputer({ tx: null, effect: { res: 7 } }, true)
    renderCall(computer, 'read')
    await settleFee()
    fireEvent.click(screen.getByRole('button', { name: 'Call method' }))
    await waitFor(() => expect(screen.getByText('7')).toBeTruthy())
    expect(screen.getByText('Return value')).toBeTruthy()
    expect(screen.queryByText(MINER_FEE_REQUIRED)).toBeNull()
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.broadcast).not.toHaveBeenCalled()
    expect(computer.encode).toHaveBeenCalledWith(
      expect.objectContaining({ exp: 'smartObject.read()', fund: false, sign: false }),
    )
  })

  it('asks for a fee when the call builds a transaction, then funds it', async () => {
    const tx = { toHex: () => 'abcd', txId: 'txid' }
    const computer = fakeComputer({ tx, effect: { res: { n: 2 } } })
    renderCall(computer, 'inc')
    await settleFee()
    fireEvent.click(screen.getByRole('button', { name: 'Call method' }))
    await waitFor(() => expect(screen.getByText(MINER_FEE_REQUIRED)).toBeTruthy())
    expect(computer.setFee).not.toHaveBeenCalled()
    expect(computer.broadcast).not.toHaveBeenCalled()
    expect(computer.encode).toHaveBeenCalledWith(
      expect.objectContaining({ fund: false, sign: false }),
    )

    fireEvent.change(screen.getByLabelText('Miner fee (sat/byte)'), { target: { value: '3' } })
    fireEvent.click(screen.getByRole('button', { name: 'Call method' }))
    await waitFor(() => expect(computer.broadcast).toHaveBeenCalledWith(tx))
    expect(computer.setFee).toHaveBeenCalledWith(3)
    const funded = computer.encode.mock.calls.at(-1)?.[0] as { fund?: boolean; sign?: boolean }
    expect(funded.fund).toBeUndefined()
    expect(funded.sign).toBeUndefined()
  })

  it('keeps the watch-only flow once a fee is set', async () => {
    const computer = fakeComputer(
      { tx: { toHex: () => 'abcd', txId: 'txid' }, effect: { res: { n: 2 } } },
      true,
    )
    renderCall(computer, 'inc')
    await settleFee()
    fireEvent.change(screen.getByLabelText('Miner fee (sat/byte)'), { target: { value: '2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Call method' }))
    await waitFor(() => expect(computer.setFee).toHaveBeenCalledWith(2))
    expect(screen.getAllByText('Connect the wallet to broadcast.').length).toBeGreaterThan(0)
    expect(computer.broadcast).not.toHaveBeenCalled()
    expect(computer.encode).toHaveBeenCalledWith(
      expect.objectContaining({ exp: 'smartObject.inc()', fund: true, sign: false }),
    )
  })
})
