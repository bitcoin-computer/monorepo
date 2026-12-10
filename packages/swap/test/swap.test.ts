import { expect } from 'chai'
import { Computer, SmartContract } from '@bitcoin-computer/lib'
import { NFT, NftHelper } from '@bitcoin-computer/TBC721'
import { Token } from '@bitcoin-computer/TBC20'
import dotenv from 'dotenv'
import { Swap, SwapHelper } from '../src/swap.js'
import { meta } from '../src/utils/index.js'
import path from 'path'

const envPaths = [
  path.resolve(process.cwd(), './packages/node/.env'), // workspace root
  '../node/.env', // when running from local
]

for (const envPath of envPaths) {
  dotenv.config({ path: envPath })
}

describe('Swap', () => {
  let nftA: NFT
  let nftB: NFT
  const url = process.env.BCN_URL
  const chain = process.env.BCN_CHAIN
  const network = process.env.BCN_NETWORK
  const alice = new Computer({ url, chain, network })
  const bob = new Computer({ url, chain, network })

  before('Before', async () => {
    await alice.faucet(10e8)
    await bob.faucet(10e8)
  })

  describe('Examples from docs', () => {
    it('Should work without helper classes', async () => {
      // Alice and Bob create one NFT each
      nftA = await alice.new(NFT, ['a', 'AAA', 'URL'])
      nftB = await bob.new(NFT, ['b', 'BBB', 'URL'])

      // Alice builds a partially signed swap transaction
      const { tx } = await alice.encode({
        exp: `${Swap} new Swap(nftA, nftB)`,
        env: { nftA: nftA._rev, nftB: nftB._rev },
      })

      // Bob signs and broadcasts the swap transaction
      await bob.sign(tx)
      await bob.broadcast(tx)
    })

    it('Should work with helper classes', async () => {
      // Alice creates helper objects
      const nftHelperA = new NftHelper(alice)
      const swapHelperA = new SwapHelper(alice)

      // Alice deploys the smart contracts
      await nftHelperA.deploy()
      await swapHelperA.deploy()

      // Alice mints an NFT
      nftA = await nftHelperA.mint('a', 'AAA', 'URL')

      // Bob creates helper objects from the module specifiers
      const nftHelperB = new NftHelper(bob, nftHelperA.mod)
      const swapHelperB = new SwapHelper(bob, swapHelperA.mod)

      // Bob mints an NFT to pay for Alice's's NFT
      nftB = await nftHelperB.mint('b', 'BBB', 'URL')

      // Bob creates a swap transaction
      const { tx } = await swapHelperB.createSwapTx(nftA, nftB)

      // Alice checks the swap transaction
      await swapHelperA.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())

      // Alice signs an broadcasts the transaction to execute the swap
      await alice.sign(tx)
      await alice.broadcast(tx)

      // Bob reads the updated state from the blockchain
      const { env } = await bob.sync(tx.getId())
      const a = env.a as SmartContract<typeof NFT>
      const b = env.b as SmartContract<typeof NFT>
      expect(a.name).deep.eq('a')
      expect(a._owners).deep.eq([bob.getPublicKey()])
      expect(b.name).deep.eq('b')
      expect(b._owners).deep.eq([alice.getPublicKey()])
    })
  })

  describe('Creating two NFTs to be swapped', () => {
    it('Alice creates an NFT', async () => {
      nftA = await alice.new(NFT, ['A', 'AAA', 'URL'])
      expect(nftA).to.matchPattern({
        ...meta,
        name: 'A',
        artist: 'AAA',
        url: 'URL',
        _owners: [alice.getPublicKey()],
      })
    })

    it('Bob creates an NFT', async () => {
      nftB = await bob.new(NFT, ['B', 'BBB', 'URL'])
      expect(nftB).to.matchPattern({
        ...meta,
        name: 'B',
        artist: 'BBB',
        url: 'URL',
        _owners: [bob.getPublicKey()],
      })
    })
  })

  describe('Executing a swap', async () => {
    let tx: any
    let txId: string
    let swapHelper: SwapHelper

    before('Before creating an offer', async () => {
      swapHelper = new SwapHelper(alice)
    })

    it('Executes the swap', async () => {
      // Alice deploys a swap contract
      await swapHelper.deploy()

      // Alice builds, funds, and signs a swap transaction
      ;({ tx } = await swapHelper.createSwapTx(nftA, nftB))

      // Bob checks the swap transaction with his own computer, whose key signs it
      const bobsSwapHelper = new SwapHelper(bob, swapHelper.mod)
      await bobsSwapHelper.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())

      // Bob signs the swap transaction
      await bob.sign(tx)

      // Bob broadcasts the swap transaction
      txId = await bob.broadcast(tx)
      expect(txId).not.undefined

      // a is now owned by Bob
      const { env } = await bob.sync(txId)
      const aSwapped = env.a
      expect(aSwapped).to.matchPattern({
        ...meta,
        name: 'A',
        artist: 'AAA',
        url: 'URL',
        _owners: [bob.getPublicKey()],
      })

      // b is now owned by Alice
      const { env: env2 } = await alice.sync(txId)
      const bSwapped = env2.b
      expect(bSwapped).to.matchPattern({
        ...meta,
        name: 'B',
        artist: 'BBB',
        url: 'URL',
        _owners: [alice.getPublicKey()],
      })
    })
  })

  describe('Should work with fungible tokens', async () => {
    it('Should work for tokens', async () => {
      // Alice and Bob create one token each
      const tokenA = await alice.new(Token, [{ to: alice.getPublicKey(), amount: 10n, name: 'A' }])
      const tokenB = await bob.new(Token, [{ to: bob.getPublicKey(), amount: 100n, name: 'B' }])

      // Alice builds a partially signed swap transaction
      const { tx } = await alice.encode({
        exp: `${Swap} new Swap(tA, tB)`,
        env: { tA: tokenA._rev, tB: tokenB._rev },
      })

      // Bob signs and broadcasts the swap transaction
      await bob.sign(tx)
      const txId = await bob.broadcast(tx)
      expect(txId).a.string

      const { env } = await alice.sync(txId)
      const tA = env.tA as SmartContract<typeof NFT>
      const tB = env.tB as SmartContract<typeof NFT>
      expect(tA._owners).deep.eq([bob.getPublicKey()])
      expect(tB._owners).deep.eq([alice.getPublicKey()])

      expect(tA.amount).eq(10n)
      expect(tB.amount).eq(100n)
    })
  })
})

describe('checkSwapTx compares the swap with one it builds itself', () => {
  const url = process.env.BCN_URL
  const chain = process.env.BCN_CHAIN
  const network = process.env.BCN_NETWORK
  const alice = new Computer({ url, chain, network })
  const bob = new Computer({ url, chain, network })
  const carol = new Computer({ url, chain, network })
  let swapHelperA: SwapHelper
  let swapHelperB: SwapHelper
  let nftHelperA: NftHelper
  let nftHelperB: NftHelper
  let otherTxId: string

  // Bob builds and funds a swap of Alice's NFT for his. Alice checks it before she signs.
  async function offer() {
    const nftA = await nftHelperA.mint('a', 'AAA', 'URL')
    const nftB = await nftHelperB.mint('b', 'BBB', 'URL')
    const { tx } = await swapHelperB.createSwapTx(nftA, nftB)
    return tx
  }

  async function expectRefused(tx: any, message: string | RegExp) {
    try {
      await swapHelperA.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())
      expect.fail('should have thrown')
    } catch (err) {
      const got = (err as Error).message
      if (typeof message === 'string') expect(got).eq(message)
      else expect(got).match(message)
    }
  }

  before(async () => {
    for (const c of [alice, bob, bob]) {
      const { txId } = await c.faucet(3e8)
      await c.waitForIndexed(txId)
    }
    ;({ txId: otherTxId } = await carol.faucet(1e8))
    await carol.waitForIndexed(otherTxId)
    nftHelperA = new NftHelper(alice)
    swapHelperA = new SwapHelper(alice)
    await nftHelperA.deploy()
    await swapHelperA.deploy()
    nftHelperB = new NftHelper(bob, nftHelperA.mod)
    swapHelperB = new SwapHelper(bob, swapHelperA.mod)
  })

  it('returns the objects of the swap it was given', async () => {
    const tx = await offer()
    const { a, b } = await swapHelperA.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())
    expect(a._owners).deep.eq([bob.getPublicKey()])
    expect(b._owners).deep.eq([alice.getPublicKey()])
  })

  it('refuses a swap that sends an object to someone else', async () => {
    const tx = await offer()
    // The new Swap object, a and b.
    expect(tx.ownerOutputsLength).eq(3)
    tx.updateOutput(1, { scriptPubKey: carol.toScriptPubKey() })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a swap whose data output holds another value', async () => {
    const tx = await offer()
    const data = tx.ownerOutputsLength
    tx.updateOutput(data, { value: tx.outs[data].value + 1000n })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a swap that spends another output for an object', async () => {
    const tx = await offer()
    tx.updateInput(0, { txId: otherTxId, index: 0 })
    // decode reads the objects from the inputs, so it may refuse first.
    await expectRefused(tx, /^(Unexpected inputs|Transaction metadata has no env\.)$/)
  })

  it('refuses a swap under another module', async () => {
    const other = new SwapHelper(bob)
    await other.deploy()
    const nftA = await nftHelperA.mint('a', 'AAA', 'URL')
    const nftB = await nftHelperB.mint('b', 'BBB', 'URL')
    const { tx } = await other.createSwapTx(nftA, nftB)
    await expectRefused(tx, 'Unexpected module specifier')
  })

  it('refuses a swap with an input the checker can sign besides its own object', async () => {
    const tx = await offer()
    const coin = await alice.send(100_000n, alice.getAddress())
    await alice.waitForIndexed(coin)
    tx.addInput(Buffer.from(coin, 'hex').reverse(), 0)
    await expectRefused(tx, 'Unexpected inputs')
  })
})
