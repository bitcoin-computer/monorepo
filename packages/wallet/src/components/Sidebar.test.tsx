import { fireEvent, render, screen } from '@testing-library/react'
import { ComputerContext } from '@bitcoin-computer/components'
import type { Computer } from '@bitcoin-computer/lib'
import { MemoryRouter } from 'react-router-dom'
import { SideBar } from './Sidebar'

describe('SideBar', () => {
  it('does not offer the assets gallery', () => {
    const computer = {
      getAddress: () => 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD',
      getBalance: async () => ({ balance: 0n }),
      getChain: () => 'LTC',
      getNetwork: () => 'regtest',
      faucet: async () => {},
    } as unknown as Computer
    render(
      <ComputerContext.Provider value={computer}>
        <MemoryRouter>
          <SideBar onLock={() => {}} />
        </MemoryRouter>
      </ComputerContext.Provider>,
    )
    expect(screen.queryByRole('link', { name: 'Assets', hidden: true })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Home', hidden: true })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Send', hidden: true })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Receive', hidden: true })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Objects', hidden: true })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Account', hidden: true })).toBeInTheDocument()
  })

  it('shows an error when the balance cannot be loaded', async () => {
    const computer = {
      getAddress: () => 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD',
      getBalance: async () => {
        throw new Error('down')
      },
      getChain: () => 'LTC',
      getNetwork: () => 'regtest',
      faucet: async () => {},
    } as unknown as Computer
    render(
      <ComputerContext.Provider value={computer}>
        <MemoryRouter>
          <SideBar onLock={() => {}} />
        </MemoryRouter>
      </ComputerContext.Provider>,
    )
    expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
      'Could not load the balance.',
    )
    expect(screen.queryByText(/0\.0/)).not.toBeInTheDocument()
  })

  it('keeps the balance when fund fails', async () => {
    const computer = {
      getAddress: () => 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD',
      getBalance: async () => ({ balance: 100_000_000n }),
      getChain: () => 'LTC',
      getNetwork: () => 'regtest',
      faucet: async () => {
        throw new Error('down')
      },
    } as unknown as Computer
    render(
      <ComputerContext.Provider value={computer}>
        <MemoryRouter>
          <SideBar onLock={() => {}} />
        </MemoryRouter>
      </ComputerContext.Provider>,
    )
    expect(await screen.findByText(/1\.0/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fund', hidden: true }))
    expect(await screen.findByRole('alert', { hidden: true })).toHaveTextContent(
      'Could not fund this wallet.',
    )
    expect(screen.getByText(/1\.0/)).toBeInTheDocument()
    expect(screen.queryByText(/0\.0/)).not.toBeInTheDocument()
  })
})
