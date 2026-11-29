/**
 * This module is software people may run. It is not an offering of securities
 * by BCDB Inc. There is no promise of profit, dividend, or repurchase. BCDB
 * Inc. does not custody user keys or user inventory in this module.
 * MIT License.
 */
import type { Transaction as TransactionType } from '@bitcoin-computer/lib'
import { NFT } from '@bitcoin-computer/TBC721'
import { Contract } from '@bitcoin-computer/lib'

export class Swap extends Contract {
  constructor(a: NFT, b: NFT) {
    super()
    const [ownerA] = a._owners
    const [ownerB] = b._owners
    a.transfer(ownerB)
    b.transfer(ownerA)
  }
}

export class SwapHelper {
  computer: any
  mod?: string

  constructor(computer: any, mod?: string) {
    this.computer = computer
    this.mod = mod
  }

  async deploy() {
    this.mod = await this.computer.deploy(`export ${Swap}`)
    return this.mod
  }

  async createSwapTx(a: any, b: any) {
    return this.computer.encode({
      exp: `new Swap(a, b)`,
      env: { a: a._rev, b: b._rev },
      mod: this.mod,
    })
  }

  async checkSwapTx(tx: TransactionType, pubKeyA: string, pubKeyB: string) {
    const { exp, env, mod } = await this.computer.decode(tx)
    if (exp !== 'new Swap(a, b)') throw new Error('Unexpected expression')
    if (mod !== this.mod) throw new Error('Unexpected module specifier')

    const {
      effect: { res: r, env: e },
    } = await this.computer.encode({ exp, env, mod })

    if (r === undefined) throw new Error('Unexpected result')
    if (Object.keys(e).toString() !== 'a,b') throw new Error('Unexpected environment')

    const { a, b } = e

    if (a._owners.toString() !== pubKeyB) throw new Error('Unexpected owner')
    if (b._owners.toString() !== pubKeyA) throw new Error('Unexpected owner')

    return e
  }
}
