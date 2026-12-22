// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('flowbite', () => ({
  initFlowbite() {},
}))

vi.mock('@bitcoin-computer/lib', () => ({
  Computer: class {},
}))

import { Gallery } from '../src/Gallery'
import { ComputerContext } from '../src/ComputerContext'

function renderGallery(getOUTXOs: () => Promise<unknown>) {
  const computer = {
    getOUTXOs,
    getUrl: () => 'http://127.0.0.1:1031',
  }
  return render(
    <ComputerContext.Provider value={computer as never}>
      <MemoryRouter>
        <Gallery.WithPagination />
      </MemoryRouter>
    </ComputerContext.Provider>,
  )
}

describe('Gallery errors', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('says the node cannot be reached instead of Network Error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderGallery(() =>
      Promise.reject(
        Object.assign(new Error('Network Error'), {
          code: 'ERR_NETWORK',
          config: { url: 'http://127.0.0.1:1031/v1/LTC/regtest/rpc' },
        }),
      ),
    )
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe(
      "Can't reach the node at http://127.0.0.1:1031. Start it and leave it running. See packages/node/README.md.",
    )
  })

  it('keeps a gallery error that is not a down node', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    renderGallery(() => Promise.reject(new Error('Request failed with status code 500')))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toBe('Request failed with status code 500')
  })
})
