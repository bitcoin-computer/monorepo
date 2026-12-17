import { describe, expect, it } from 'vitest'
import { txIdFromBroadcastBody } from '../src/provider/broadcast'

describe('broadcast body', () => {
  it('reads the transaction id the node returns', () => {
    expect(txIdFromBroadcastBody('abc')).toBe('abc')
    expect(txIdFromBroadcastBody({ txid: 'def' })).toBe('def')
    expect(() => txIdFromBroadcastBody({})).toThrow(/transaction id/)
  })
})
