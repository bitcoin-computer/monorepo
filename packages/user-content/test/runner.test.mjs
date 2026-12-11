import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  callRender,
  functionExpression,
  inspectClass,
  refusesWalletEmbedder,
  renderMessage,
} from '../public/runner.js'

describe('sandbox runner', () => {
  it('returns plain class source and does not keep the class', () => {
    const result = inspectClass('class Counter extends Contract { inc() { this.n = 1 } }')
    assert.equal(result.ok, true)
    assert.equal(result.name, 'Counter')
    assert.match(result.classSource, /^class Counter extends Contract/)
    assert.equal('prototype' in result, false)
  })

  it('rejects a class that does not extend Contract', () => {
    const result = inspectClass('class Note { }')
    assert.equal(result.ok, false)
    assert.match(result.error, /extend Contract/)
  })

  it('calls render with plain state and the reply omits the view', () => {
    const source = functionExpression('render() { return this.n + 1 }')
    const outcome = callRender(source.replace(/^function /, ''), { n: 2 })
    assert.equal(outcome.ok, true)
    assert.equal(outcome.value, 3)
    const reply = renderMessage(outcome)
    assert.deepEqual(reply, { ok: true, rendered: true })
    assert.equal('value' in reply, false)
  })

  it('refuses the wallet as an embedder', () => {
    assert.equal(
      refusesWalletEmbedder('https://wallet.example/send', 'https://wallet.example'),
      true,
    )
    assert.equal(
      refusesWalletEmbedder('https://explorer.example/objects/1', 'https://wallet.example'),
      false,
    )
  })
})
