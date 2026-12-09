import { fireEvent, render, screen } from '@testing-library/react'
import { ComputerContext } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import Transactions from './Transactions'

function computerWith(
  listTxs: () => Promise<{ sentTxs: { txId: string; satoshis: bigint }[]; receivedTxs: [] }>,
) {
  return { listTxs } as unknown as Computer
}

describe('Transactions', () => {
  it('shows an error instead of empty rows when the list fails', async () => {
    render(
      <ComputerContext.Provider
        value={computerWith(async () => {
          throw new Error('down')
        })}
      >
        <Transactions />
      </ComputerContext.Provider>,
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load transactions.')
    expect(screen.queryByRole('columnheader', { name: 'Transaction Id' })).not.toBeInTheDocument()
  })

  it('keeps the rows when a later request fails', async () => {
    let fail = false
    render(
      <ComputerContext.Provider
        value={computerWith(async () => {
          if (fail) throw new Error('down')
          return { sentTxs: [{ txId: 'abc123', satoshis: 1n }], receivedTxs: [] }
        })}
      >
        <Transactions />
      </ComputerContext.Provider>,
    )
    expect(await screen.findByText('abc123')).toBeInTheDocument()
    fail = true
    fireEvent.click(screen.getByRole('heading', { name: /Transactions/ }).querySelector('svg')!)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load transactions.')
    expect(screen.getByText('abc123')).toBeInTheDocument()
  })
})
