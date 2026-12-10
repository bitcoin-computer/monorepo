import { Transaction } from '@bitcoin-computer/lib'
import type { Transaction as TransactionType } from '@bitcoin-computer/lib'

/**
 * Throws unless `tx` is `expected`, a transaction built here from the same expression, objects
 * and module, apart from the parts the other party fills in later.
 *
 * Compared: each input, each output's value, the script of each output that holds an object, and
 * the ioMap, which says which input's object each output holds. Replay keeps a transaction only
 * when these match what its expression computes, and the data outputs that hold the ioMap are not
 * signed. The data outputs' scripts are not compared: they hold the chain's public key and the
 * encoded expression, which the caller checks with `decode`.
 *
 * - `otherPartyInputs`: inputs the other party sets later, such as its payment.
 * - `otherPartyOutputs`: outputs whose script the other party sets later, such as the one that
 *   receives what it buys. Their values are still compared.
 * - `builderOutputs`: outputs that hold an object owned by whoever builds the transaction, such
 *   as a new object it creates. Their scripts are not compared.
 * - `funded`: `tx` may have more inputs and outputs after those of `expected`: the funding and
 *   change of whoever built it. Otherwise the counts must be equal.
 */
export function assertSameAsBuilt(
  tx: TransactionType,
  expected: TransactionType,
  opts: {
    otherPartyInputs?: number[]
    otherPartyOutputs?: number[]
    builderOutputs?: number[]
    funded?: boolean
  } = {},
): void {
  const {
    otherPartyInputs = [],
    otherPartyOutputs = [],
    builderOutputs = [],
    funded = false,
  } = opts

  const insFit = funded
    ? tx.ins.length >= expected.ins.length
    : tx.ins.length === expected.ins.length
  if (!insFit) throw new Error('Unexpected inputs')
  expected.ins.forEach((want, i) => {
    if (otherPartyInputs.includes(i)) return
    const got = tx.ins[i]
    if (!got.hash.equals(want.hash) || got.index !== want.index)
      throw new Error('Unexpected inputs')
  })

  const outsFit = funded
    ? tx.outs.length >= expected.outs.length
    : tx.outs.length === expected.outs.length
  if (!outsFit) throw new Error('Unexpected outputs')
  expected.outs.forEach((want, i) => {
    const got = tx.outs[i]
    if (got.value !== want.value) throw new Error('Unexpected outputs')
    const holdsObject = i < expected.ownerOutputsLength
    const setElsewhere = otherPartyOutputs.includes(i) || builderOutputs.includes(i)
    if (holdsObject && !setElsewhere && !got.script.equals(want.script))
      throw new Error('Unexpected outputs')
  })

  const ioMap = (t: TransactionType) => JSON.stringify(Transaction.fromTransaction(t).ioMap)
  if (ioMap(tx) !== ioMap(expected)) throw new Error('Unexpected ioMap')
}
