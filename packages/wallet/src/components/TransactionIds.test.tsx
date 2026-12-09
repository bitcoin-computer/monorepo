import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import {
  ObjectLinks,
  TransitionUnavailable,
  transitionComponent,
} from '@bitcoin-computer/components'

const View = transitionComponent

describe('transaction ids', () => {
  it('renders object and module ids as text', () => {
    render(
      <ObjectLinks.Provider value={false}>
        <MemoryRouter>
          <View transition={{ exp: 'name', env: { name: 'abc123' }, mod: 'modrev' }} />
          <TransitionUnavailable kind="module" txn="deployrev" />
        </MemoryRouter>
      </ObjectLinks.Provider>,
    )
    expect(screen.getByText('abc123').closest('a')).toBeNull()
    expect(screen.getByText('modrev').closest('a')).toBeNull()
    expect(screen.getByText('View module').closest('a')).toBeNull()
    expect(screen.getByText('abc123')).toBeInTheDocument()
    expect(screen.getByText('modrev')).toBeInTheDocument()
  })
})
