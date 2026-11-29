import { Computer } from '@bitcoin-computer/lib'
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
 * The creator's claim() runs this class, not the stored module.
 * Same rules as Commodity, with the delay the test deploy writes on chain.
 */
export class OpenCommodity extends Commodity {
  async claim() {
    if (this._rev !== this._root)
      throw new Error('claim() can only be called on the mint creation revision of an object')
    const creationTxId = this._id.split(':')[0].toLowerCase()
    const blockHeight = await computer.txIdToBlockHeight(creationTxId)
    const { mod } = await computer.decode(creationTxId)
    if (!mod) throw new Error('Could not recover module from creation tx')
    const [winnerRev] = await computer.getOTXOs({
      mod,
      blockHeight,
      previous: 'NULL',
      order: 'ASC',
      limit: 1,
    })
    if (!winnerRev) throw new Error(`No objects of this module found for block ${blockHeight}`)
    if (this._id !== winnerRev)
      throw new Error(`Object ${this._id} is not canonical for host block ${blockHeight}. `)
    if (!(await this.isGenuine()))
      throw new Error('Only objects belonging to a genuine mint lineage may claim the subsidy')
    const deployHeight = await computer.txIdToBlockHeight(mod.split(':')[0].toLowerCase())
    const start = deployHeight + 0
    this.mod = mod
    const subsidy = Commodity.getSubsidy(blockHeight - start)
    if (subsidy === 0n) throw new Error('Issuance window closed')
    this.amount = subsidy
  }
}

CommodityHelper.prototype.mint = async function (to, salt, name = '', symbol = '') {
  if (!this.mod) throw new Error('Commodity module specifier is not set')
  return this.computer.new(
    OpenCommodity,
    [{ to, salt, amount: 0n, name, symbol }],
    this.mod,
  )
}
