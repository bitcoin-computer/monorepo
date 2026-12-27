import { fireEvent, render, screen } from '@testing-library/react'
import { ComputerContext } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { MemoryRouter } from 'react-router-dom'
import Transactions from './Transactions'

function computerWith(
  listTxs: () => Promise<{ sentTxs: { txId: string; satoshis: bigint }[]; receivedTxs: [] }>,
) {
  return { listTxs, getChain: () => 'LTC' } as unknown as Computer
}

function renderTransactions(computer: Computer) {
  render(
    <MemoryRouter>
      <ComputerContext.Provider value={computer}>
        <Transactions />
      </ComputerContext.Provider>
    </MemoryRouter>,
  )
}

describe('Transactions', () => {
  it('shows an error instead of empty rows when the list fails', async () => {
    renderTransactions(
      computerWith(async () => {
        throw new Error('down')
      }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load transactions.')
    expect(screen.queryByRole('columnheader', { name: 'Transaction Id' })).not.toBeInTheDocument()
  })

  it('keeps the rows when a later request fails', async () => {
    let fail = false
    renderTransactions(
      computerWith(async () => {
        if (fail) throw new Error('down')
        return { sentTxs: [{ txId: 'abc123', satoshis: 1n }], receivedTxs: [] }
      }),
    )
    expect(await screen.findByText('abc123')).toBeInTheDocument()
    fail = true
    fireEvent.click(screen.getByRole('heading', { name: /Transactions/ }).querySelector('svg')!)
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load transactions.')
    expect(screen.getByText('abc123')).toBeInTheDocument()
  })
})
