/**
 * This module is software people may run. It is not an offering of securities
 * by BCDB Inc. There is no promise of profit, dividend, or repurchase. BCDB
 * Inc. does not custody user keys or user inventory in this module.
 * MIT License.
 */
import { Buffer } from 'buffer'
import { Transaction } from '@bitcoin-computer/lib'
import type { Transaction as TransactionType } from '@bitcoin-computer/lib'
import { Payment, PaymentMock } from './payment.js'
import { assertSameAsBuilt } from './utils/same-as-built.js'
import { Contract } from '@bitcoin-computer/lib'

const sighashType = Transaction.SIGHASH_SINGLE | Transaction.SIGHASH_ANYONECANPAY

export class Sale extends Contract {
  static exec(o: any, p: Payment) {
    const [ownerN] = o._owners
    const [ownerP] = p._owners
    o.transfer(ownerP)
    p.transfer(ownerN)
    return [p, o]
  }
}

export class SaleHelper {
  computer: any
  mod?: string

  constructor(computer: any, mod?: string) {
    this.computer = computer
    this.mod = mod
  }

  async deploy() {
    this.mod = await this.computer.deploy(`export ${Sale}`)
    return this.mod
  }

  createSaleTx(object: any, payment: PaymentMock) {
    return this.computer.encode({
      exp: `Sale.exec(o, p)`,
      env: { o: object._rev, p: payment._rev },
      mocks: { p: payment },
      sighashType,
      inputIndex: 0,
      fund: false,
      mod: this.mod,
    })
  }

  async isSaleTx(tx: TransactionType): Promise<boolean> {
    try {
      const { exp, mod } = await this.computer.decode(tx)
      return exp === 'Sale.exec(o, p)' && mod === this.mod
    } catch {
      return false
    }
  }

  /**
   * Checks a sale before the buyer pays for it and returns its price. With `objectRev`, the
   * sale must move exactly that revision.
   */
  async checkSaleTx(
    tx: TransactionType,
    opts: { objectRev?: string; mock?: PaymentMock } = {},
  ): Promise<bigint> {
    const { exp, env, mod } = await this.computer.decode(tx)
    if (exp !== 'Sale.exec(o, p)') throw new Error('Unexpected expression')
    if (mod !== this.mod) throw new Error('Unexpected module specifier')
    if (opts.objectRev !== undefined && env.o !== opts.objectRev)
      throw new Error('Unexpected object')

    // As this is a mock for checking saleTx, it can be with any public key. A sale built with
    // another kind of mock is checked with that kind, given in `opts.mock`.
    const p = opts.mock ?? new PaymentMock(tx.outs[0].value)
    env.p = p._rev
    const mocks = { p }
    const fund = false
    const sign = false
    const { tx: expected, effect } = await this.computer.encode({
      exp,
      env,
      mod,
      mocks,
      fund,
      sign,
      sighashType,
    })

    if (effect.res === undefined) throw new Error('Unexpected result')
    if (Object.keys(effect.env).toString() !== 'o,p') throw new Error('Unexpected environment')

    // The maker signs input 0 and output 0 only, so the rest can change after signing, and the
    // buyer's wallet pays for every output. Compare with the sale just built, including the
    // script of the price in output 0, or replay would not keep the sale. Input 1 is the
    // payment, which the buyer sets, and so is output 1's script.
    assertSameAsBuilt(tx, expected, { otherPartyInputs: [1], otherPartyOutputs: [1] })
    return tx.outs[0].value
  }

  static finalizeSaleTx(tx: TransactionType, payment: { _rev: string }, scriptPubKey: Buffer) {
    const [paymentTxId, paymentIndex] = payment._rev.split(':')
    const index = parseInt(paymentIndex, 10)
    tx.updateInput(1, { txId: paymentTxId, index })
    tx.updateOutput(1, { scriptPubKey })
    return tx
  }
}
