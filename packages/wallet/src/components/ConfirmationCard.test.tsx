import { afterEach, describe, expect, it } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ConfirmationCard } from './ConfirmationCard'
import type { TxView } from '../provider/decode'

const view: TxView = {
  inputs: [{ txid: 'aa', vout: 0, value: 1000, label: 'from-address' }],
  outputs: [{ value: 900, label: 'Data' }],
  fee: 100,
  previous: {},
}

describe('confirmation card', () => {
  it('shows the effect, the amounts, and declines without confirming', async () => {
    const user = userEvent.setup()
    let confirmed = false
    let declined = false
    render(
      <ConfirmationCard
        effect={{ res: { name: 'coin' }, env: { holder: 'addr' } }}
        view={view}
        onConfirm={() => {
          confirmed = true
        }}
        onDecline={() => {
          declined = true
        }}
      />,
    )
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent('coin')
    expect(card).toHaveTextContent('holder')
    expect(card).toHaveTextContent('1000 satoshis')
    expect(card).toHaveTextContent('from-address')
    expect(card).toHaveTextContent('Data')
    expect(card).toHaveTextContent('100 satoshis')
    await user.click(screen.getByRole('button', { name: 'Decline' }))
    expect(declined).toBe(true)
    expect(confirmed).toBe(false)
  })

  it('says what a sale signature covers', () => {
    const sale = {
      ...view,
      inputs: [{ ...view.inputs[0], sighashType: 0x83 }],
    }
    render(<ConfirmationCard view={sale} onConfirm={() => {}} onDecline={() => {}} />)
    expect(screen.getByTestId('confirmation-card')).toHaveTextContent(
      'This signature covers only input 0 and output 0. Other inputs and outputs can change.',
    )
  })

  it('shows a placeholder input as filled in later on a partial transaction', () => {
    const partial: TxView = {
      inputs: [
        view.inputs[0],
        { txid: '0'.repeat(64), vout: 0, value: 0, label: 'Filled in later', placeholder: true },
      ],
      outputs: view.outputs,
      fee: null,
      partial: true,
      previous: {},
    }
    render(<ConfirmationCard view={partial} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent('This transaction is partial.')
    expect(card).toHaveTextContent('Filled in later')
    expect(card).toHaveTextContent('Not signed by this wallet')
    expect(card).not.toHaveTextContent('Fee')
  })

  it("shows BCDB's fee and the network fee as separate lines", () => {
    const withFee = { ...view, fee: 10000, bcdbFee: 7860 }
    render(<ConfirmationCard view={withFee} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent("BCDB's fee: 7860 satoshis")
    // view.fee is inputs minus outputs, so the BCDB data outputs are not in it.
    expect(card).toHaveTextContent('Network fee: 10000 satoshis')
    expect(card).not.toHaveTextContent('Network fee: 2140 satoshis')
  })

  it("shows BCDB's fee as 0 for a transaction without data outputs", () => {
    const plain = { ...view, fee: 100, bcdbFee: 0 }
    render(<ConfirmationCard view={plain} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).toHaveTextContent("BCDB's fee: 0 satoshis")
    expect(card).toHaveTextContent('Network fee: 100 satoshis')
  })

  it('shows neither fee line for a partial transaction', () => {
    const partial: TxView = {
      inputs: [
        view.inputs[0],
        { txid: '0'.repeat(64), vout: 0, value: 0, label: 'Filled in later', placeholder: true },
      ],
      outputs: view.outputs,
      fee: null,
      bcdbFee: 0,
      partial: true,
      previous: {},
    }
    render(<ConfirmationCard view={partial} onConfirm={() => {}} onDecline={() => {}} />)
    const card = screen.getByTestId('confirmation-card')
    expect(card).not.toHaveTextContent("BCDB's fee")
    expect(card).not.toHaveTextContent('Network fee')
  })
})

type ObserverOptions = IntersectionObserverInit & { trackVisibility?: boolean; delay?: number }

class FakeObserver {
  static records: FakeObserver[] = []
  static honorTrack = false
  callback: IntersectionObserverCallback
  options: ObserverOptions
  trackVisibility: boolean
  observed: Element[] = []

  constructor(callback: IntersectionObserverCallback, options?: ObserverOptions) {
    this.callback = callback
    this.options = options ?? {}
    this.trackVisibility = FakeObserver.honorTrack && options?.trackVisibility === true
    FakeObserver.records.push(this)
  }

  observe(element: Element) {
    this.observed.push(element)
  }

  unobserve() {}

  disconnect() {
    this.observed = []
  }

  takeRecords() {
    return []
  }
}

function watching(): FakeObserver {
  const record = [...FakeObserver.records].reverse().find((item) => item.observed.length > 0)
  if (!record) throw new Error('confirmation card is not observed')
  return record
}

function emit(partial: {
  isIntersecting: boolean
  intersectionRatio: number
  isVisible?: boolean
}) {
  const record = watching()
  const entry = {
    isIntersecting: partial.isIntersecting,
    intersectionRatio: partial.intersectionRatio,
    isVisible: partial.isVisible,
    target: record.observed[0],
  } as unknown as IntersectionObserverEntry
  act(() => {
    record.callback([entry], record as unknown as IntersectionObserver)
  })
}

const box = {
  x: 8,
  y: 8,
  left: 8,
  top: 8,
  right: 308,
  bottom: 208,
  width: 300,
  height: 200,
  toJSON() {
    return {}
  },
} as DOMRect

function place(card: HTMLElement) {
  card.getBoundingClientRect = () => box
}

describe('confirmation card visibility', () => {
  let restoreHit: (() => void) | undefined
  let hit: Element | null = null

  afterEach(() => {
    cleanup()
    restoreHit?.()
    restoreHit = undefined
    FakeObserver.records = []
    FakeObserver.honorTrack = false
    Reflect.deleteProperty(window, 'IntersectionObserver')
    Reflect.deleteProperty(window, 'IntersectionObserverEntry')
  })

  function install(honorTrack: boolean) {
    FakeObserver.honorTrack = honorTrack
    FakeObserver.records = []
    window.IntersectionObserver = FakeObserver as unknown as typeof IntersectionObserver
    window.IntersectionObserverEntry = class Entry {} as unknown as typeof IntersectionObserverEntry
    if (honorTrack) {
      Object.defineProperty(window.IntersectionObserverEntry.prototype, 'isVisible', {
        configurable: true,
        value: false,
      })
    }
    const previous = document.elementFromPoint
    document.elementFromPoint = (() => hit) as typeof document.elementFromPoint
    restoreHit = () => {
      document.elementFromPoint = previous
    }
    window.innerWidth = 1024
    window.innerHeight = 768
  }

  function renderCard() {
    let confirmed = false
    render(
      <ConfirmationCard
        view={view}
        onConfirm={() => {
          confirmed = true
        }}
        onDecline={() => {}}
      />,
    )
    const card = screen.getByTestId('confirmation-card')
    place(card)
    hit = card
    return {
      card,
      button: screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement,
      confirmed: () => confirmed,
    }
  }

  it('keeps Confirm disabled until trackVisibility reports the card fully visible', async () => {
    install(true)
    const { button, confirmed } = renderCard()
    const observer = watching()
    expect(observer.trackVisibility).toBe(true)
    expect(observer.options.trackVisibility).toBe(true)
    expect(observer.options.delay).toBeGreaterThanOrEqual(100)
    expect(observer.options.threshold).toBe(1)
    expect(button.disabled).toBe(true)

    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: false })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(confirmed()).toBe(false)

    emit({ isIntersecting: true, intersectionRatio: 0.4, isVisible: true })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)

    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: true })
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(button.disabled).toBe(true)
    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: false })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)

    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: true })
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    expect(confirmed()).toBe(true)
  })

  it('rejects Confirm when the card is occluded at click time', async () => {
    install(true)
    const { card, button, confirmed } = renderCard()
    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: true })
    await waitFor(() => expect(button.disabled).toBe(false))
    hit = document.body
    fireEvent.click(button)
    expect(confirmed()).toBe(false)
    expect(button.disabled).toBe(true)
    expect(card).toBeTruthy()
  })

  it('uses a hit-test fallback when trackVisibility is not supported', async () => {
    install(false)
    const { card, button, confirmed } = renderCard()
    const observer = watching()
    expect(observer.trackVisibility).toBe(false)
    expect(observer.options.trackVisibility).toBeUndefined()
    expect(observer.options.threshold).toBe(1)

    emit({ isIntersecting: true, intersectionRatio: 1 })
    await new Promise((resolve) => setTimeout(resolve, 40))
    hit = document.body
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(confirmed()).toBe(false)

    hit = card
    card.style.opacity = '0'
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)

    card.style.opacity = '1'
    card.style.visibility = 'hidden'
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)

    card.style.visibility = 'visible'
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await waitFor(() => expect(button.disabled).toBe(false))
    const child = card.querySelector('button')
    if (!child) throw new Error('confirm button missing')
    hit = child
    fireEvent.click(button)
    expect(confirmed()).toBe(true)

    hit = document.body
    await waitFor(() => expect(button.disabled).toBe(true))
  })

  const tallView: TxView = {
    inputs: [{ txid: 'aa', vout: 0, value: 50000, label: 'from-address' }],
    outputs: Array.from({ length: 30 }, (_, index) => ({
      value: 1000 + index,
      label: `Output ${index}`,
    })),
    fee: 100,
    bcdbFee: 0,
    previous: {},
  }

  const fittedBox = {
    x: 16,
    y: 72,
    left: 16,
    top: 72,
    right: 432,
    bottom: 760,
    width: 416,
    height: 688,
    toJSON() {
      return {}
    },
  } as DOMRect

  function renderTall() {
    let confirmed = false
    render(
      <ConfirmationCard
        effect={{ res: { name: 'coin', detail: 'x'.repeat(2000) }, env: { holder: 'addr' } }}
        view={tallView}
        onConfirm={() => {
          confirmed = true
        }}
        onDecline={() => {}}
      />,
    )
    const card = screen.getByTestId('confirmation-card')
    const body = screen.getByTestId('confirmation-card-body')
    const button = screen.getByRole('button', { name: 'Confirm' }) as HTMLButtonElement
    card.getBoundingClientRect = () => fittedBox
    hit = card
    return { card, body, button, confirmed: () => confirmed }
  }

  function expectScrollSplit(body: HTMLElement, button: HTMLButtonElement) {
    expect(body.className).toContain('overflow-y-auto')
    expect(body.className).toContain('min-h-0')
    expect(body.contains(button)).toBe(false)
    expect(body).toHaveTextContent('Output 29')
    expect(body).toHaveTextContent('50000 satoshis')
    expect(body).toHaveTextContent('100 satoshis')
    expect(screen.getByTestId('confirmation-card').className).toContain('flex-1')
    expect(screen.getByTestId('confirmation-card').className).toContain('min-h-[16rem]')
    expect(screen.getByTestId('confirmation-card').className).not.toContain('min-h-0')
  }

  it('arms Confirm when a card taller than the window fits in the drawer', async () => {
    install(true)
    window.innerWidth = 1280
    window.innerHeight = 800
    const { body, button, confirmed } = renderTall()
    expectScrollSplit(body, button)
    expect(fittedBox.height).toBeLessThan(window.innerHeight)
    expect(fittedBox.bottom).toBeLessThanOrEqual(window.innerHeight)

    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: false })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(confirmed()).toBe(false)

    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: true })
    await waitFor(() => expect(button.disabled).toBe(false))
    hit = document.body
    fireEvent.click(button)
    expect(confirmed()).toBe(false)
    expect(button.disabled).toBe(true)

    hit = button
    emit({ isIntersecting: true, intersectionRatio: 1, isVisible: true })
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    expect(confirmed()).toBe(true)
  })

  it('does not confirm a fitted tall card when it is covered or hidden', async () => {
    install(false)
    window.innerWidth = 1280
    window.innerHeight = 800
    const { card, body, button, confirmed } = renderTall()
    expectScrollSplit(body, button)
    const observer = watching()
    expect(observer.trackVisibility).toBe(false)

    hit = document.body
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(confirmed()).toBe(false)

    hit = card
    card.style.visibility = 'hidden'
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(confirmed()).toBe(false)

    card.style.visibility = 'visible'
    card.style.opacity = '0'
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)

    card.style.opacity = '1'
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await waitFor(() => expect(button.disabled).toBe(false))
    fireEvent.click(button)
    expect(confirmed()).toBe(true)
  })

  it('keeps Confirm disabled when the card box is taller than the window', async () => {
    install(false)
    window.innerWidth = 1280
    window.innerHeight = 800
    const { card, button, confirmed } = renderTall()
    card.getBoundingClientRect = () =>
      ({
        x: 16,
        y: 72,
        left: 16,
        top: 72,
        right: 432,
        bottom: 1224,
        width: 416,
        height: 1152,
        toJSON() {
          return {}
        },
      }) as DOMRect
    hit = card
    emit({ isIntersecting: true, intersectionRatio: 1 })
    await new Promise((resolve) => setTimeout(resolve, 180))
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(confirmed()).toBe(false)
  })
})
