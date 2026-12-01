import { render, screen } from '@testing-library/react'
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
    expect(screen.getByRole('link', { name: 'Send', hidden: true })).toBeInTheDocument()
  })
})
