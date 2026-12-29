// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { formatEffect, plainJson, PreSignView } from '../src/provider/PreSignView'

afterEach(() => {
  cleanup()
})

class HiddenBalance {
  balance = 'real-balance'
  note = 'own-note'
  amount = 2n

  get secret() {
    throw new Error('prototype getter called')
  }

  spend() {
    throw new Error('method called')
  }

  toJSON() {
    return { balance: 'spoofed-secret' }
  }
}

class EmptyJson {
  balance = 'real-balance'
  note = 'own-note'

  toJSON() {
    return {}
  }
}

describe('plainJson', () => {
  it('keeps own fields when toJSON returns an empty object', () => {
    expect(JSON.stringify(new EmptyJson())).toBe('{}')
    expect(plainJson(new EmptyJson())).toEqual({ balance: 'real-balance', note: 'own-note' })
  })

  it('keeps own fields when toJSON spoofs them', () => {
    const contract = new HiddenBalance()
    Object.defineProperty(contract, 'trap', {
      enumerable: true,
      get() {
        throw new Error('own getter called')
      },
    })
    Object.defineProperty(contract, 'hidden', {
      value: 'hidden-secret',
      enumerable: false,
    })
    expect(JSON.stringify(contract)).toBe('{"balance":"spoofed-secret"}')
    expect(plainJson(contract)).toEqual({
      balance: 'real-balance',
      note: 'own-note',
      amount: '2',
    })
    expect(formatEffect(contract)).toBe(`{
  "balance": "real-balance",
  "note": "own-note",
  "amount": "2"
}`)
  })

  it('copies nested data, arrays, null, and bigints, and stops at a cycle', () => {
    const shared = { tag: 'shared' }
    const list: unknown[] = [1n, null, shared]
    list.push(list)
    const root: { name: string; list: unknown[]; self?: unknown } = { name: 'root', list }
    root.self = root
    expect(plainJson({ a: shared, b: shared, root, missing: undefined })).toEqual({
      a: { tag: 'shared' },
      b: { tag: 'shared' },
      root: { name: 'root', list: ['1', null, { tag: 'shared' }, null], self: null },
    })
  })

  it('does not copy enumerable properties from the prototype', () => {
    const proto = { injected: 'from-prototype' }
    const obj = Object.create(proto) as { balance: string }
    obj.balance = 'real-balance'
    expect(plainJson(obj)).toEqual({ balance: 'real-balance' })
  })
})

describe('PreSignView', () => {
  it('renders effect.res and effect.env from encode', () => {
    render(
      <PreSignView
        effect={{
          res: { _rev: 'unsigned:0', name: 'coin' },
          env: { smartObject: 'prev:1' },
        }}
      />,
    )
    const view = screen.getByTestId('pre-sign-effect')
    const text = view.textContent || ''
    expect(text).toContain('effect.res')
    expect(text).toContain('coin')
    expect(text).toContain('effect.env')
    expect(text).toContain('prev:1')
    expect(text).toContain('unsigned transaction')
  })

  it('shows own fields when the contract toJSON hides or spoofs them', () => {
    render(<PreSignView effect={{ res: new EmptyJson(), env: new HiddenBalance() }} />)
    const text = screen.getByTestId('pre-sign-effect').textContent || ''
    expect(text).toContain('real-balance')
    expect(text).toContain('own-note')
    expect(text).toContain('"amount": "2"')
    expect(text).not.toContain('spoofed-secret')
  })
})
