import { fireEvent, render, screen } from '@testing-library/react'
import { ComputerContext } from '@bitcoin-computer/components'
import type { Computer, TXORecord } from '@bitcoin-computer/lib'
import { Objects } from './Objects'

function record(rev: string): TXORecord {
  return {
    rev,
    address: 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD',
    satoshis: 1000n,
    asm: '',
  }
}

function renderObjects(computer: object) {
  render(
    <ComputerContext.Provider value={computer as unknown as Computer}>
      <Objects />
    </ComputerContext.Provider>,
  )
}

describe('Objects', () => {
  it('explains an empty wallet', async () => {
    renderObjects({
      getChain: () => 'LTC',
      getPublicKey: () => '02ab',
      getOUTXOs: async () => [],
    })
    expect(await screen.findByText('No smart objects yet.')).toBeInTheDocument()
    expect(screen.getByText(/application state stored on Litecoin/i)).toBeInTheDocument()
  })

  it('shows a readable error when the list fails', async () => {
    renderObjects({
      getChain: () => 'LTC',
      getPublicKey: () => '02ab',
      getOUTXOs: async () => {
        throw new Error('down')
      },
    })
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load smart objects.')
  })

  it('shows an object’s public fields after the user asks', async () => {
    class Counter {
      value = 1
    }
    renderObjects({
      getChain: () => 'LTC',
      getPublicKey: () => '02ab',
      getOUTXOs: async () => [record('aa:0')],
      sync: async () => new Counter(),
    })
    expect(await screen.findByText('aa:0')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Show state' }))
    expect(await screen.findByText('Counter')).toBeInTheDocument()
    expect(screen.getByText('value')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
    expect(screen.getByText(/confirm the new state/i)).toBeInTheDocument()
  })
})
