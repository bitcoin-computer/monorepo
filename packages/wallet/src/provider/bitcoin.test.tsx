import { cleanup, render, screen } from '@testing-library/react'
import { Buffer } from 'buffer'
import { bitcoinFromHex, confirmationNote, transitionBuildFrom } from './bitcoin'
import { ConfirmationCard } from '../components/ConfirmationCard'
import type { TxView } from './decode'

afterEach(() => {
  cleanup()
})

describe('transition build', () => {
  it('maps an env index to the revision of that input', () => {
    const hash = Buffer.alloc(32, 7)
    const build = transitionBuildFrom(
      { exp: '__bc__.inc()', env: { __bc__: 0 }, v: '0', ioMap: [0] },
      [{ hash, index: 3 }],
    )
    expect(build).toEqual({
      exp: '__bc__.inc()',
      env: { __bc__: `${Buffer.from(hash).reverse().toString('hex')}:3` },
    })
  })

  it('rejects an env index that is not an integer', () => {
    const hash = Buffer.alloc(32, 7)
    expect(
      transitionBuildFrom({ exp: 'new C()', env: { __bc__: '0' } }, [{ hash, index: 0 }]),
    ).toBe(undefined)
  })
})

describe('confirmation note', () => {
  it('states when a payload was not replayed', () => {
    expect(confirmationNote(undefined, false)).toMatch(/no Bitcoin Computer payload/)
    expect(confirmationNote({ kind: 'encrypted', objects: [] }, false)).toMatch(/not verified/)
    expect(
      confirmationNote({ kind: 'module', moduleSource: 'export const x = 1', objects: [] }, false),
    ).toMatch(/not executed/)
    expect(confirmationNote({ kind: 'offchain', objects: [] }, false)).toMatch(/not verified/)
    expect(confirmationNote({ kind: 'transition', exp: 'new C()', objects: [] }, false)).toMatch(
      /not verified/,
    )
    expect(confirmationNote({ kind: 'transition', exp: 'new C()', objects: [] }, true)).toMatch(
      /replayed/,
    )
  })
})

const decoded: TxView = {
  inputs: [
    {
      txid: 'aa',
      vout: 1,
      value: 20000,
      label: 'Object',
      owners: ['02aa', '03bb'],
    },
  ],
  outputs: [{ value: 20000, label: 'Object', extra: 'Owners 02aa, 03bb' }],
  fee: 0,
  previous: { 0: '00' },
  bitcoin: {
    kind: 'transition',
    exp: 'new C()',
    objects: [{ owners: ['02aa', '03bb'], satoshis: 20000 }],
    build: { exp: 'new C()', env: {} },
  },
}

describe('confirmation card payload', () => {
  it('shows the replayed effect, the expression, and the owners', () => {
    render(
      <ConfirmationCard
        view={decoded}
        note={confirmationNote(decoded.bitcoin, true)}
        effect={{ res: { _owners: ['02aa', '03bb'], name: 'coin' }, env: {} }}
        onConfirm={() => {}}
        onDecline={() => {}}
      />,
    )
    const card = screen.getByTestId('confirmation-card')
    expect(screen.getByTestId('confirmation-note')).toHaveTextContent('replayed')
    expect(screen.getByTestId('bc-expression')).toHaveTextContent('new C()')
    expect(card).toHaveTextContent('coin')
    expect(card).toHaveTextContent('Object')
    expect(card).toHaveTextContent('Owners 02aa, 03bb')
    expect(card).toHaveTextContent('Owners 02aa, 03bb · aa:1')
  })

  it('shows the expression and owners when the effect was not verified', () => {
    render(
      <ConfirmationCard
        view={decoded}
        note={confirmationNote(decoded.bitcoin, false)}
        onConfirm={() => {}}
        onDecline={() => {}}
      />,
    )
    expect(screen.getByTestId('confirmation-note')).toHaveTextContent('not verified')
    expect(screen.queryByTestId('pre-sign-effect')).toBeNull()
    expect(screen.getByTestId('bc-expression')).toHaveTextContent('new C()')
    expect(screen.getByTestId('confirmation-card')).toHaveTextContent('Owners 02aa, 03bb')
  })

  it('shows module source as unread code', () => {
    const view: TxView = {
      ...decoded,
      bitcoin: { kind: 'module', moduleSource: 'export const counter = 1', objects: [] },
    }
    render(
      <ConfirmationCard
        view={view}
        note={confirmationNote(view.bitcoin, false)}
        onConfirm={() => {}}
        onDecline={() => {}}
      />,
    )
    expect(screen.getByTestId('confirmation-note')).toHaveTextContent('not executed')
    expect(screen.getByTestId('bc-module')).toHaveTextContent('export const counter = 1')
  })
})

describe('bitcoin payload', () => {
  it('ignores a transaction hex that cannot be read', () => {
    expect(bitcoinFromHex('00')).toBeUndefined()
  })
})
