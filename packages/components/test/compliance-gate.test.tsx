// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ACK_STORAGE_KEY } from '../src/compliance/ack'
import { ATTESTATION_VERSION } from '../src/compliance/copy'
import { ResidencyGate } from '../src/compliance/ResidencyGate'

function Secret() {
  return <div>account-balance-secret</div>
}

describe('ResidencyGate', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)

  it('shows the block page for a blocked IP and does not render the app', async () => {
    render(
      <ResidencyGate geoblock attestation={false} resolveBlocked={async () => true}>
        <Secret />
      </ResidencyGate>,
    )
    expect(await screen.findByRole('heading', { name: /not available in your region/i })).toBeTruthy()
    expect(screen.queryByText('account-balance-secret')).toBeNull()
    expect(document.querySelector('input')).toBeNull()
  })

  it('renders the app for an allowed IP when attestation is off', async () => {
    render(
      <ResidencyGate geoblock attestation={false} resolveBlocked={async () => false}>
        <Secret />
      </ResidencyGate>,
    )
    expect(await screen.findByText('account-balance-secret')).toBeTruthy()
  })

  it('asks for the attestation once, then not on the next load', async () => {
    const { unmount } = render(
      <ResidencyGate geoblock={false} attestation>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.queryByText('account-balance-secret')).toBeNull()
    expect(document.querySelector('input')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'I confirm' }))
    expect(screen.getByText('account-balance-secret')).toBeTruthy()
    const stored = JSON.parse(localStorage.getItem(ACK_STORAGE_KEY) ?? '{}') as {
      version?: string
      timestamp?: string
    }
    expect(stored.version).toBe(ATTESTATION_VERSION)
    expect(Number.isNaN(Date.parse(stored.timestamp ?? ''))).toBe(false)
    expect(Object.keys(stored).sort()).toEqual(['timestamp', 'version'])

    unmount()
    render(
      <ResidencyGate geoblock={false} attestation>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.getByText('account-balance-secret')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'I confirm' })).toBeNull()
  })

  it('does not grant use when the attestation is declined', () => {
    render(
      <ResidencyGate geoblock={false} attestation>
        <Secret />
      </ResidencyGate>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    expect(screen.getByText(/cannot use this application/i)).toBeTruthy()
    expect(screen.queryByText('account-balance-secret')).toBeNull()
    expect(localStorage.getItem(ACK_STORAGE_KEY)).toBeNull()
  })

  it('asks again when the stored text version is old', () => {
    localStorage.setItem(
      ACK_STORAGE_KEY,
      JSON.stringify({ version: '1999-01-01', timestamp: '2026-11-29T00:00:00.000Z' }),
    )
    render(
      <ResidencyGate geoblock={false} attestation>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.getByRole('button', { name: 'I confirm' })).toBeTruthy()
    expect(screen.queryByText('account-balance-secret')).toBeNull()
  })

  it('does not show the app while the region check is still pending', () => {
    render(
      <ResidencyGate geoblock attestation={false} resolveBlocked={() => new Promise(() => {})}>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.getByRole('heading', { name: /checking access/i })).toBeTruthy()
    expect(screen.queryByText('account-balance-secret')).toBeNull()
  })
})
