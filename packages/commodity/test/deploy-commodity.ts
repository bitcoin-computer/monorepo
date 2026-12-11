import { Computer, SmartContract } from '@bitcoin-computer/lib'
import { Commodity } from '../src/commodity.js'
import { CommodityHelper } from '../src/helper.js'

/** Deploy the real module source with the start delay patched. Test-only. Default 0 opens at once. */
export async function deployCommodity(computer: Computer, startDelay = 0): Promise<string> {
  if (!Number.isInteger(startDelay) || startDelay < 0) {
    throw new Error('start delay must be a non-negative integer')
  }
  const source = CommodityHelper.moduleSource()
  const next = source.replaceAll('deployHeight + 18000', `deployHeight + ${startDelay}`)
  if (next === source) throw new Error("module source has no 'deployHeight + 18000'")
  return computer.deploy(next)
}

/**
 * Mint from the deployed module.
 * helper.mint claims with the stored module's delay, not the local class.
 */
export async function mintCommodity(
  computer: Computer,
  mod: string,
  salt: string,
): Promise<SmartContract<typeof Commodity>> {
  const exp = `new Commodity({ to: '${computer.getPublicKey()}', salt: '${salt}', amount: 0n })`
  const { tx, effect } = await computer.encode({ exp, mod })
  await computer.broadcast(tx)
  await computer.waitForIndexed(tx.getId())
  const created = effect.res as SmartContract<typeof Commodity>
  return computer.sync<typeof Commodity>(created._rev)
}
