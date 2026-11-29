import { Computer, SmartContract } from '@bitcoin-computer/lib'
import { Commodity } from '../src/commodity.js'
import { CommodityHelper } from '../src/helper.js'

/** Deploy the real module source with the start delay patched to 0. Test-only. */
export async function deployCommodity(computer: Computer): Promise<string> {
  const source = CommodityHelper.moduleSource()
  const next = source.replaceAll('deployHeight + 18000', 'deployHeight + 0')
  if (next === source) throw new Error("module source has no 'deployHeight + 18000'")
  return computer.deploy(next)
}

/**
 * Mint from the deployed module so claim() is the stored function.
 * `computer.new` would run the local class instead.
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
