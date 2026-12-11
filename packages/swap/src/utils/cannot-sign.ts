import type { Transaction } from '@bitcoin-computer/lib'

/**
 * Throws if `computer` can sign an input of `tx` from `first` on. It signs a copy of `tx` the way
 * `computer.sign(tx)` would, which signs every input its key can sign, and looks for those
 * inputs among them.
 */
export async function assertCannotSignFrom(
  computer: any,
  tx: Transaction,
  first: number,
): Promise<void> {
  const trial = tx.clone()
  await computer.sign(trial)
  for (let i = first; i < tx.ins.length; i += 1)
    if (signature(trial.ins[i]) !== signature(tx.ins[i])) throw new Error('Unexpected inputs')
}

function signature(input: { script: Buffer; witness?: Buffer[] }): string {
  const witness = (input.witness ?? []).map((w) => w.toString('hex'))
  return JSON.stringify([input.script.toString('hex'), witness])
}
