import type { Transaction } from '@bitcoin-computer/lib'

/**
 * Throws unless `tx` spends the inputs and pays the output values of `expected`, a transaction
 * built here from the same expression, objects and module.
 *
 * - `otherPartyInputs`: inputs the other party sets later, such as its payment. Not compared.
 * - `funded`: `tx` may have more inputs and outputs after those of `expected`: the funding and
 *   change of whoever built it. Otherwise the counts must be equal.
 * - `ownerScripts`: also compare the scripts of the outputs that hold objects. The scripts of
 *   the data outputs hold the builder's key, so they are never compared.
 * - `builderOutputs`: outputs that hold an object owned by whoever builds the transaction, such
 *   as a new object it creates. Their scripts are not compared.
 */
export function assertSameAsBuilt(
  tx: Transaction,
  expected: Transaction,
  opts: {
    otherPartyInputs?: number[]
    funded?: boolean
    ownerScripts?: boolean
    builderOutputs?: number[]
  } = {},
): void {
  const { otherPartyInputs = [], funded = false, ownerScripts = false, builderOutputs = [] } = opts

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
    const compareScript =
      ownerScripts && i < expected.ownerOutputsLength && !builderOutputs.includes(i)
    if (compareScript && !got.script.equals(want.script)) throw new Error('Unexpected outputs')
  })
}
