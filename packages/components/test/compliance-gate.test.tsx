// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ACK_STORAGE_KEY, readAck, writeAck } from '../src/compliance/ack'
import { ATTESTATION_VERSION } from '../src/compliance/copy'
import { ResidencyGate } from '../src/compliance/ResidencyGate'

function Secret() {
  return <div>account-balance-secret</div>
}

describe('ResidencyGate', () => {
  beforeEach(() => localStorage.clear())
  afterEach(cleanup)

  it('renders the app when attestation is off', () => {
    render(
      <ResidencyGate attestation={false}>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.getByText('account-balance-secret')).toBeTruthy()
  })

  it('asks for the attestation once, then not on the next load', () => {
    const { unmount } = render(
      <ResidencyGate attestation>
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
      <ResidencyGate attestation>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.getByText('account-balance-secret')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'I confirm' })).toBeNull()
  })

  it('does not grant use when the attestation is declined', () => {
    render(
      <ResidencyGate attestation>
        <Secret />
      </ResidencyGate>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }))
    expect(screen.getByText(/cannot use this application/i)).toBeTruthy()
    expect(screen.queryByText('account-balance-secret')).toBeNull()
    expect(localStorage.getItem(ACK_STORAGE_KEY)).toBeNull()
  })

  it('still shows the confirm page when storage is blocked', () => {
    const storage = Object.getOwnPropertyDescriptor(window, 'localStorage')
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('The operation is insecure.', 'SecurityError')
      },
    })
    try {
      render(
        <ResidencyGate attestation>
          <Secret />
        </ResidencyGate>,
      )
      expect(screen.getByRole('button', { name: 'I confirm' })).toBeTruthy()
      fireEvent.click(screen.getByRole('button', { name: 'I confirm' }))
      expect(screen.getByText('account-balance-secret')).toBeTruthy()
    } finally {
      if (storage) Object.defineProperty(window, 'localStorage', storage)
    }
  })

  it('still opens the app when saving the acknowledgement throws', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('The operation is insecure.', 'SecurityError')
    })
    try {
      render(
        <ResidencyGate attestation>
          <Secret />
        </ResidencyGate>,
      )
      fireEvent.click(screen.getByRole('button', { name: 'I confirm' }))
      expect(screen.getByText('account-balance-secret')).toBeTruthy()
    } finally {
      setItem.mockRestore()
    }
  })

  it('treats a throwing store as no acknowledgement', () => {
    const storage = {
      getItem() {
        throw new Error('blocked')
      },
      setItem() {
        throw new Error('blocked')
      },
    }
    expect(readAck(storage)).toBeNull()
    expect(() =>
      writeAck({ version: ATTESTATION_VERSION, timestamp: '2026-11-30T00:00:00.000Z' }, storage),
    ).not.toThrow()
  })

  it('asks again when the stored text version is old', () => {
    localStorage.setItem(
      ACK_STORAGE_KEY,
      JSON.stringify({ version: '1999-01-01', timestamp: '2026-11-29T00:00:00.000Z' }),
    )
    render(
      <ResidencyGate attestation>
        <Secret />
      </ResidencyGate>,
    )
    expect(screen.getByRole('button', { name: 'I confirm' })).toBeTruthy()
    expect(screen.queryByText('account-balance-secret')).toBeNull()
  })
})
