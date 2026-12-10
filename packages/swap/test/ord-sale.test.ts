import { expect } from 'chai'
import * as chai from 'chai'
import chaiMatchPattern from 'chai-match-pattern'
import { Computer, Transaction } from '@bitcoin-computer/lib'
import { NFT, NftHelper } from '@bitcoin-computer/TBC721'
import dotenv from 'dotenv'
import { OrdSale, OrdSaleHelper } from '../src/ord-sale.js'
import { Payment, PaymentMock } from '../src/payment.js'
import { meta } from '../src/utils/index.js'
import path from 'path'

const envPaths = [
  path.resolve(process.cwd(), './packages/node/.env'), // workspace root
  '../node/.env', // when running from local
]

for (const envPath of envPaths) {
  dotenv.config({ path: envPath })
}

const url = process.env.BCN_URL
const chain = process.env.BCN_CHAIN
const network = process.env.BCN_NETWORK

let mockSatoshis = 7860n
if (chain !== 'BTC' && chain !== 'LTC') mockSatoshis *= 10n

chai.use(chaiMatchPattern)
const _ = chaiMatchPattern.getLodashModule()

describe('Ord Sale', () => {
  const nftPrice = BigInt(1e8)

  describe('Examples from docs', () => {
    it('Should work without helper classes', async () => {
      // Create and fund wallets
      const seller = new Computer({ url, chain, network })
      const buyer = new Computer({ url, chain, network })
      await seller.faucet(1e8)
      await buyer.faucet(11e8)

      // Seller creates a special output that contains the ordinal
      const txId = await seller.send(BigInt(1e4), seller.getAddress())
      const ordinalRev = `${txId}:0`

      // Seller mints an NFT
      const { effect, tx: mintTx } = await seller.encode({
        // ensure that the first output of tx with txId is the first input
        include: [ordinalRev],

        // Creates output that contains on-chain object and ordinal
        exp: `${NFT} new NFT('name', 'artist', 'url')`,
      })
      await seller.broadcast(mintTx)
      const nft = effect.res as any

      // Verify that the first input of mintTx is ordinalRev
      expect(mintTx.inputs[0]).eq(ordinalRev)

      // Seller creates partially signed swap as a sale offer
      const paymentMock = new PaymentMock(BigInt(mockSatoshis))
      const b1Mock = new PaymentMock(BigInt(mockSatoshis))
      const b2Mock = new PaymentMock(BigInt(mockSatoshis))

      const { SIGHASH_SINGLE, SIGHASH_ANYONECANPAY } = Transaction
      const { tx } = await seller.encode({
        exp: `${OrdSale} OrdSale.exec(b1, b2, nft, payment)`,
        env: { b1: b1Mock._rev, b2: b2Mock._rev, nft: nft._rev, payment: paymentMock._rev },
        mocks: { b1: b1Mock, b2: b2Mock, payment: paymentMock },

        sighashType: SIGHASH_SINGLE | SIGHASH_ANYONECANPAY,
        inputIndex: 2,
        fund: false,
      })

      // Buyer creates a payment object with the asking price
      const payment = await buyer.new(Payment, [BigInt(1e8)])
      const b1 = await buyer.new(Payment, [mockSatoshis])
      const b2 = await buyer.new(Payment, [mockSatoshis])

      const [b1TxId, b1Index] = b1._rev.split(':')
      tx.updateInput(0, { txId: b1TxId, index: parseInt(b1Index, 10) })

      const [b2TxId, b2Index] = b2._rev.split(':')
      tx.updateInput(1, { txId: b2TxId, index: parseInt(b2Index, 10) })

      const [paymentTxId, paymentIndex] = payment._rev.split(':')
      tx.updateInput(3, { txId: paymentTxId, index: parseInt(paymentIndex, 10) })

      const scriptPubKey = seller.toScriptPubKey()

      tx.updateOutput(0, { scriptPubKey })
      tx.updateOutput(1, { scriptPubKey })
      tx.updateOutput(3, { scriptPubKey })

      // Buyer funds, signs, and broadcasts to execute the sale
      await buyer.fund(tx)
      await buyer.sign(tx)
      await buyer.broadcast(tx)
    })

    it('Should work with helper classes', async () => {
      // Create and fund wallets
      const alice = new Computer({ url, chain, network })
      const bob = new Computer({ url, chain, network })
      await alice.faucet(1e8)
      await bob.faucet(11e8)

      // Alice creates helper objects
      const nftHelper = new NftHelper(alice)
      const saleHelperA = new OrdSaleHelper(alice)

      // Alice deploys the smart contracts
      await nftHelper.deploy()
      await saleHelperA.deploy()

      // Alice mints an NFT
      const nftA = await nftHelper.mint('a', 'AAA', 'URL')

      // Alice creates a payment mock
      const paymentMock = new PaymentMock(BigInt(nftPrice))
      const b1Mock = new PaymentMock(BigInt(mockSatoshis))
      const b2Mock = new PaymentMock(BigInt(mockSatoshis))

      // Alice creates a swap transaction
      const { tx } = await saleHelperA.createSaleTx(b1Mock, b2Mock, nftA, paymentMock)

      // Bob checks the sale transaction
      const saleHelperB = new OrdSaleHelper(bob, saleHelperA.mod)
      expect(await saleHelperB.checkSaleTx(tx)).eq(nftPrice)

      // Bob creates the payment and finalizes the transaction
      const payment = await bob.new(Payment, [nftPrice])
      const b1 = await bob.new(Payment, [mockSatoshis])
      const b2 = await bob.new(Payment, [mockSatoshis])
      const finalTx = OrdSaleHelper.finalizeSaleTx(tx, b1, b2, payment, bob.toScriptPubKey()!)

      // Bob signs an broadcasts the transaction to execute the swap
      await bob.fund(finalTx)
      await bob.sign(finalTx)
      await bob.broadcast(finalTx)

      // Bob reads the updated state from the blockchain
      const { env } = await bob.sync(finalTx.getId())
      const { nft: n, payment: p } = env

      expect(p._satoshis).eq(nftPrice)
      expect(n._owners).deep.eq([bob.getPublicKey()])
      expect(p._owners).deep.eq([alice.getPublicKey()])
    })
  })

  describe('Detailed Tests', () => {
    let tx: any
    const fee = 1e6
    let sellerPublicKey: string
    let nft: NFT

    before(async () => {
      // Shared seller-side setup (runs for any .only inside Detailed Tests)
      const seller = new Computer({ url, chain, network })
      sellerPublicKey = seller.getPublicKey()
      const saleHelper = new OrdSaleHelper(seller)

      await seller.faucet(1e8)
      await saleHelper.deploy()

      nft = await seller.new(NFT, ['name', 'artist', 'URL'])

      const b1Mock = new PaymentMock(BigInt(mockSatoshis))
      const b2Mock = new PaymentMock(BigInt(mockSatoshis))
      const paymentMock = new PaymentMock(BigInt(nftPrice))
      ;({ tx } = await saleHelper.createSaleTx(b1Mock, b2Mock, nft, paymentMock))
    })

    describe('Creating an NFT and an offer to sell', () => {
      it('Seller creates an NFT', async () => {
        expect(nft).to.matchPattern({ name: 'name', artist: 'artist', url: 'URL', ...meta })
      })

      it('The third input representing the nft has been signed by seller, the other inputs are unsigned', () => {
        expect(tx.ins).to.have.lengthOf(4)
        expect(tx.ins[0].script).to.have.lengthOf(0) // b1 before
        expect(tx.ins[1].script).to.have.lengthOf(0) // b2 before
        expect(tx.ins[2].script).to.have.lengthOf.above(0) // nft before
        expect(tx.ins[3].script).to.have.lengthOf(0) // payment
      })

      it("The third output's value is nftPrice, the others are according to the _satoshis in the returned objects", () => {
        expect(tx.outs[0].value).eq(mockSatoshis * 2n) // b1 after
        expect(tx.outs[1].value).greaterThan(0) // t after
        expect(tx.outs[2].value).eq(nftPrice) // p after
        expect(tx.outs[3].value).eq(mockSatoshis) // b2 after
      })
    })

    describe('Executing the sale', () => {
      const buyer = new Computer({ url, chain, network })
      const computer = new Computer({ url, chain, network })
      let b1: Payment
      let b2: Payment
      let payment: Payment
      let txId: string

      before(async () => {
        await buyer.faucet(Number(nftPrice) + fee + 1e8)

        b1 = await buyer.new(Payment, [mockSatoshis])
        b2 = await buyer.new(Payment, [mockSatoshis])
        payment = await buyer.new(Payment, [nftPrice])

        // Finalize, fund, sign and broadcast the sale
        tx = OrdSaleHelper.finalizeSaleTx(tx, b1, b2, payment, buyer.toScriptPubKey()!)
        await buyer.fund(tx)
        await buyer.sign(tx)
        txId = await buyer.broadcast(tx)
      })

      it('Buyer creates a payment object', async () => {
        expect(payment).matchPattern({
          _id: _.isString,
          _rev: _.isString,
          _root: _.isString,
          _owners: [buyer.getPublicKey()],
          _satoshis: nftPrice,
        })
      })

      it('Buyer broadcast the swap transaction to execute the sale', async () => {
        expect(typeof txId).eq('string')
      })

      it('Seller now owns the payment', async () => {
        const { env } = (await computer.sync(txId)) as any
        expect(env.payment._owners).deep.eq([sellerPublicKey])
      })

      it('Buyer now owns the nft', async () => {
        const { env } = (await computer.sync(txId)) as any
        expect(env.nft._owners).deep.eq([buyer.getPublicKey()])
      })
    })
  })
})

describe('OrdSaleHelper.checkSaleTx compares the sale with one it builds itself', () => {
  const nftPrice = BigInt(1e8)
  const seller = new Computer({ url, chain, network })
  const buyer = new Computer({ url, chain, network })
  const sellerHelper = new OrdSaleHelper(seller)
  let checker: OrdSaleHelper
  let otherTxId: string

  // A fresh offer: the seller signs input 2 (the NFT) and output 2 (the price) only.
  async function offer(nft?: NFT): Promise<Transaction> {
    const n = nft ?? (await seller.new(NFT, ['a', 'artist', 'URL']))
    const { tx } = await sellerHelper.createSaleTx(
      new PaymentMock(mockSatoshis),
      new PaymentMock(mockSatoshis),
      n,
      new PaymentMock(nftPrice),
    )
    return tx
  }

  async function expectRefused(tx: Transaction, message: string | RegExp, opts = {}) {
    try {
      await checker.checkSaleTx(tx, opts)
      expect.fail('should have thrown')
    } catch (err) {
      const got = (err as Error).message
      if (typeof message === 'string') expect(got).eq(message)
      else expect(got).match(message)
    }
  }

  before(async () => {
    const { txId } = await seller.faucet(3e8)
    await seller.waitForIndexed(txId)
    ;({ txId: otherTxId } = await buyer.faucet(1e8))
    await buyer.waitForIndexed(otherTxId)
    checker = new OrdSaleHelper(buyer, await sellerHelper.deploy())
  })

  it('returns the price of an honest sale', async () => {
    expect(await checker.checkSaleTx(await offer())).eq(nftPrice)
  })

  it('returns the price of a sale of the given revision', async () => {
    const nft = await seller.new(NFT, ['a', 'artist', 'URL'])
    expect(await checker.checkSaleTx(await offer(nft), { objectRev: nft._rev })).eq(nftPrice)
  })

  it('refuses a sale of another object', async () => {
    const shown = await seller.new(NFT, ['a', 'artist', 'URL'])
    await expectRefused(await offer(), 'Unexpected object', { objectRev: shown._rev })
  })

  it('refuses a sale with an output added after it was signed', async () => {
    const tx = await offer()
    tx.addOutput(seller.toScriptPubKey(), 100_000n)
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a sale whose last output asks for more', async () => {
    const tx = await offer()
    const last = tx.outs.length - 1
    expect(last).to.be.greaterThan(3)
    tx.updateOutput(last, { value: tx.outs[last].value + 100_000n })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a sale whose NFT output asks for more', async () => {
    const tx = await offer()
    tx.updateOutput(1, { value: tx.outs[1].value + 100_000n })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a sale with an input added', async () => {
    const tx = await offer()
    tx.addInput(Buffer.from(otherTxId, 'hex').reverse(), 0)
    await expectRefused(tx, 'Unexpected inputs')
  })

  it('refuses a sale under another module', async () => {
    const other = new OrdSaleHelper(seller)
    await other.deploy()
    const nft = await seller.new(NFT, ['a', 'artist', 'URL'])
    const { tx } = await other.createSaleTx(
      new PaymentMock(mockSatoshis),
      new PaymentMock(mockSatoshis),
      nft,
      new PaymentMock(nftPrice),
    )
    await expectRefused(tx, 'Unexpected module specifier')
  })

  it('refuses a sale whose price output has another script of the same value', async () => {
    const tx = await offer()
    tx.updateOutput(2, { scriptPubKey: buyer.toScriptPubKey() })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a sale whose ioMap is not the one its expression gives', async () => {
    const tx = await offer()
    expect(tx.ioMap).deep.eq([0, 3, 1, 2])
    setIoMap(tx, [0, 3, 2, 1], seller)
    await expectRefused(tx, 'Unexpected ioMap')
  })
})

// Rewrites the data outputs of a transaction that has no funding with another ioMap. The data
// outputs are not signed, so they can change after the seller signs.
function setIoMap(tx: Transaction, ioMap: number[], computer: Computer) {
  const metaData = { ...tx.onChainMetaData, ioMap }
  tx.outs.splice(tx.ownerOutputsLength)
  tx.createDataOuts([], metaData, computer.db.wallet)
  expect(tx.ioMap).deep.eq(ioMap)
}
