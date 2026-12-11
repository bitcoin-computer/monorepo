/**
 * This module is software people may run. It is not an offering of securities
 * by BCDB Inc. There is no promise of profit, dividend, or repurchase. BCDB
 * Inc. does not custody user keys or user inventory in this module.
 * MIT License.
 */
import { NFT } from '@bitcoin-computer/TBC721'
import type { Transaction as TransactionType } from '@bitcoin-computer/lib'
import { Transaction } from '@bitcoin-computer/lib'
import { Buffer } from 'buffer'
import { Payment, PaymentMock } from './payment.js'
import { Contract } from '@bitcoin-computer/lib'
import { assertSameAsBuilt } from './utils/same-as-built.js'

export class OrdSale extends Contract {
  static exec(b1: Payment, b2: Payment, n: NFT, p: Payment) {
    const [ownerT] = n._owners
    const [ownerP] = p._owners
    n.transfer(ownerP)
    p.transfer(ownerT)
    b1.setSatoshis(b1._satoshis + b2._satoshis)
    return [b1, n, p, b2]
  }
}

export class OrdSaleHelper {
  computer: any
  mod?: string

  constructor(computer: any, mod?: string) {
    this.computer = computer
    this.mod = mod
  }

  async deploy() {
    this.mod = await this.computer.deploy(`export ${OrdSale}`)
    return this.mod
  }

  async createSaleTx(b1Mock: PaymentMock, b2Mock: PaymentMock, nft: NFT, paymentMock: PaymentMock) {
    const { SIGHASH_SINGLE, SIGHASH_ANYONECANPAY } = Transaction

    return this.computer.encode({
      exp: `OrdSale.exec(b1, b2, nft, payment)`,
      env: { b1: b1Mock._rev, b2: b2Mock._rev, nft: nft._rev, payment: paymentMock._rev },
      mocks: { b1: b1Mock, b2: b2Mock, payment: paymentMock },

      sighashType: SIGHASH_SINGLE | SIGHASH_ANYONECANPAY,
      inputIndex: 2,
      fund: false,
      mod: this.mod,
    })
  }

  /**
   * Checks a sale before the buyer pays for it and returns its price, output 2. With
   * `objectRev`, the sale must move exactly that revision of the NFT. `exec` returns
   * `[b1, nft, payment, b2]`, and b1 then holds b1 + b2, so the buyer's own b1 and b2 must hold
   * output 0 minus output 3, and output 3.
   */
  async checkSaleTx(tx: TransactionType, opts: { objectRev?: string } = {}): Promise<bigint> {
    const { exp, env, mod } = await this.computer.decode(tx)
    if (exp !== 'OrdSale.exec(b1, b2, nft, payment)') throw new Error('Unexpected expression')
    if (mod !== this.mod) throw new Error('Unexpected module specifier')
    if (opts.objectRev !== undefined && env.nft !== opts.objectRev)
      throw new Error('Unexpected object')
    if (tx.outs.length < 4) throw new Error('Unexpected outputs')

    const b2Satoshis = BigInt(tx.outs[3].value)
    const b1Satoshis = BigInt(tx.outs[0].value) - b2Satoshis
    const price = BigInt(tx.outs[2].value)
    if (b1Satoshis <= 0n) throw new Error('Unexpected outputs')
    const mocks = {
      b1: new PaymentMock(b1Satoshis),
      b2: new PaymentMock(b2Satoshis),
      payment: new PaymentMock(price),
    }
    const { SIGHASH_SINGLE, SIGHASH_ANYONECANPAY } = Transaction
    const { tx: expected, effect } = await this.computer.encode({
      exp,
      env: { ...env, b1: mocks.b1._rev, b2: mocks.b2._rev, payment: mocks.payment._rev },
      mocks,
      sighashType: SIGHASH_SINGLE | SIGHASH_ANYONECANPAY,
      inputIndex: 2,
      fund: false,
      sign: false,
      mod,
    })
    if (effect.res === undefined) throw new Error('Unexpected result')
    if (Object.keys(effect.env).toString() !== 'b1,b2,nft,payment')
      throw new Error('Unexpected environment')

    // The seller signs input 2 and output 2 only, so the rest can change after signing, and the
    // buyer's wallet pays for every output. Compare with the sale just built, including the
    // script of the price in output 2, or replay would not keep the sale. Inputs 0, 1 and 3 are
    // the buyer's, and so are the scripts of outputs 0, 1 and 3.
    assertSameAsBuilt(tx, expected, { otherPartyInputs: [0, 1, 3], otherPartyOutputs: [0, 1, 3] })
    return price
  }

  static finalizeSaleTx(
    tx: TransactionType,
    b1: Payment,
    b2: Payment,
    payment: Payment,
    scriptPubKey: Buffer,
  ) {
    const [b1TxId, b1Index] = b1._rev.split(':')
    tx.updateInput(0, { txId: b1TxId, index: parseInt(b1Index, 10) })

    const [b2TxId, b2Index] = b2._rev.split(':')
    tx.updateInput(1, { txId: b2TxId, index: parseInt(b2Index, 10) })

    const [paymentTxId, paymentIndex] = payment._rev.split(':')
    tx.updateInput(3, { txId: paymentTxId, index: parseInt(paymentIndex, 10) })

    tx.updateOutput(0, { scriptPubKey })
    tx.updateOutput(1, { scriptPubKey })
    tx.updateOutput(3, { scriptPubKey })

    return tx
  }
}
