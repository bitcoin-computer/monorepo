import { Buffer } from 'buffer'
import { describe, expect, it } from 'vitest'
import { networks, Transaction } from '@bitcoin-computer/nakamotojs'
import { psbtCoversUnfunded, txHexToPsbt } from '../src/provider/psbt'

const network = networks.getNetwork('LTC', 'regtest')

function fundedPsbt(tx: Transaction, extraInput?: { hash: Buffer; index: number }, extraValue?: bigint): string {
  const copy = tx.clone()
  if (extraInput) copy.addInput(extraInput.hash, extraInput.index)
  if (extraValue !== undefined) copy.addOutput(copy.outs[0].script, extraValue)
  return txHexToPsbt(copy.toHex(), network)
}

describe('psbtCoversUnfunded', () => {
  it('accepts the same transaction and reports funded extras', () => {
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 3), 1)
    tx.ins[0].sequence = 0xfffffffe
    tx.addOutput(Buffer.from('0014' + 'ab'.repeat(20), 'hex'), 5000n)
    const same = psbtCoversUnfunded(txHexToPsbt(tx.toHex(), network), tx.toHex(), network)
    expect(same.ok).toBe(true)
    if (!same.ok) return
    expect(same.extraInputs).toEqual([])
    expect(same.extraOutputs).toEqual([])

    const hash = Buffer.alloc(32)
    hash[0] = 1
    hash[31] = 2
    const extra = psbtCoversUnfunded(
      fundedPsbt(tx, { hash, index: 4 }, 100n),
      tx.toHex(),
      network,
    )
    expect(extra.ok).toBe(true)
    if (!extra.ok) return
    expect(extra.extraInputs).toEqual([{ txid: Buffer.from(hash).reverse().toString('hex'), vout: 4 }])
    expect(extra.extraOutputs).toHaveLength(1)
  }, 20000)

  it('rejects a different version, sequence, or missing output', () => {
    const tx = new Transaction()
    tx.version = 2
    tx.addInput(Buffer.alloc(32, 4), 0)
    tx.addOutput(Buffer.from('51', 'hex'), 10n)
    const other = tx.clone()
    other.version = 1
    expect(psbtCoversUnfunded(txHexToPsbt(other.toHex(), network), tx.toHex(), network).ok).toBe(false)
    const sequenced = tx.clone()
    sequenced.ins[0].sequence = 1
    expect(psbtCoversUnfunded(txHexToPsbt(sequenced.toHex(), network), tx.toHex(), network).ok).toBe(false)
    const dropped = tx.clone()
    dropped.outs.pop()
    expect(psbtCoversUnfunded(txHexToPsbt(dropped.toHex(), network), tx.toHex(), network).ok).toBe(false)
  })

  it('requires the frame inputs and outputs first, in order', () => {
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 5), 0)
    tx.addInput(Buffer.alloc(32, 6), 1)
    tx.addOutput(Buffer.from('51', 'hex'), 10n)
    tx.addOutput(Buffer.from('52', 'hex'), 20n)

    const swapped = new Transaction()
    swapped.addInput(Buffer.from(tx.ins[0].hash), tx.ins[0].index)
    swapped.addInput(Buffer.from(tx.ins[1].hash), tx.ins[1].index)
    swapped.addOutput(tx.outs[1].script, tx.outs[1].value)
    swapped.addOutput(tx.outs[0].script, tx.outs[0].value)
    expect(psbtCoversUnfunded(txHexToPsbt(swapped.toHex(), network), tx.toHex(), network).ok).toBe(false)

    const fundingFirst = new Transaction()
    fundingFirst.addInput(Buffer.alloc(32, 9), 3)
    fundingFirst.addInput(Buffer.from(tx.ins[0].hash), tx.ins[0].index)
    fundingFirst.addInput(Buffer.from(tx.ins[1].hash), tx.ins[1].index)
    fundingFirst.addOutput(tx.outs[0].script, tx.outs[0].value)
    fundingFirst.addOutput(tx.outs[1].script, tx.outs[1].value)
    expect(psbtCoversUnfunded(txHexToPsbt(fundingFirst.toHex(), network), tx.toHex(), network).ok).toBe(false)

    const changeFirst = new Transaction()
    changeFirst.addInput(Buffer.from(tx.ins[0].hash), tx.ins[0].index)
    changeFirst.addInput(Buffer.from(tx.ins[1].hash), tx.ins[1].index)
    changeFirst.addOutput(Buffer.from('53', 'hex'), 30n)
    changeFirst.addOutput(tx.outs[0].script, tx.outs[0].value)
    changeFirst.addOutput(tx.outs[1].script, tx.outs[1].value)
    expect(psbtCoversUnfunded(txHexToPsbt(changeFirst.toHex(), network), tx.toHex(), network).ok).toBe(false)

    const appended = tx.clone()
    appended.addInput(Buffer.alloc(32, 9), 3)
    appended.addOutput(Buffer.from('53', 'hex'), 30n)
    const covered = psbtCoversUnfunded(txHexToPsbt(appended.toHex(), network), tx.toHex(), network)
    expect(covered.ok).toBe(true)
    if (!covered.ok) return
    expect(covered.extraInputs).toEqual([{ txid: Buffer.alloc(32, 9).reverse().toString('hex'), vout: 3 }])
    expect(covered.extraOutputs).toHaveLength(1)
  })
})
