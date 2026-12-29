// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ToastHost } from '../src/SnackBar'
import type { ToastItem } from '../src/toastTypes'

function installMatchMedia() {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: true,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
      dispatchEvent: () => false,
      onchange: null,
    }),
  })
}

const item: ToastItem = {
  id: 'toast-1',
  message: 'Transaction confirmed',
  variant: 'success',
  durationMs: 0,
}

describe('ToastHost', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('Should show a controlled toast and dismiss it', async () => {
    installMatchMedia()
    const onDismiss = vi.fn()
    const { rerender } = render(<ToastHost items={[item]} onDismiss={onDismiss} />)

    expect(await screen.findByText('Transaction confirmed')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    expect(onDismiss).toHaveBeenCalledWith('toast-1')

    rerender(<ToastHost items={[]} onDismiss={onDismiss} />)
    await waitFor(() => {
      expect(screen.queryByText('Transaction confirmed')).toBeNull()
    })
  })
})
