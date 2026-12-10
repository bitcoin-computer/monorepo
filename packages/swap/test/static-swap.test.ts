import { expect } from 'chai'
import { Computer, SmartContract } from '@bitcoin-computer/lib'
import { NFT, NftHelper } from '@bitcoin-computer/TBC721'

import dotenv from 'dotenv'
import { StaticSwapHelper } from '../src/static-swap.js'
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

describe('Static Swap', () => {
  let nftA: NFT
  let nftB: NFT
  const alice = new Computer({ url, chain, network })
  const bob = new Computer({ url, chain, network })

  before('Fund Alice and Bob', async () => {
    await alice.faucet(1e8)
    await bob.faucet(1e8)
  })

  describe('Example from docs', () => {
    it('Should work', async () => {
      // Alice creates helper objects
      const nftHelperA = new NftHelper(alice)
      const swapHelperA = new StaticSwapHelper(alice)

      // Alice deploys the smart contracts
      await nftHelperA.deploy()
      await swapHelperA.deploy()

      // Alice mints an NFT
      nftA = await nftHelperA.mint('a', 'AAA', 'URL')

      // Bob creates helper objects from the module specifiers
      const nftHelperB = new NftHelper(bob, nftHelperA.mod)
      const swapHelperB = new StaticSwapHelper(bob, swapHelperA.mod)

      // Bob mints an NFT to pay for Alice's NFT
      nftB = await nftHelperB.mint('b', 'BBB', 'URL')

      // Bob creates a swap transaction
      const { tx } = await swapHelperB.createSwapTx(nftA, nftB)

      // Alice checks the swap transaction
      await swapHelperA.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())

      // Alice signs and broadcasts the transaction to execute the swap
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
    before('Create two NFTs to be swapped', async () => {
      nftA = await alice.new(NFT, ['A', 'AAA', 'URL'])
      nftB = await bob.new(NFT, ['B', 'BBB', 'URL'])
    })

    it('Alice creates an NFT', async () => {
      expect(nftA).to.matchPattern({
        ...meta,
        name: 'A',
        artist: 'AAA',
        url: 'URL',
        _owners: [alice.getPublicKey()],
      })
    })

    it('Bob creates an NFT', async () => {
      expect(nftB).to.matchPattern({
        ...meta,
        name: 'B',
        artist: 'BBB',
        url: 'URL',
        _owners: [bob.getPublicKey()],
      })
    })
  })

  describe('Executing a swap', () => {
    let tx: any
    let txId: string
    let swapHelper: StaticSwapHelper

    before('Before creating an offer', async () => {
      swapHelper = new StaticSwapHelper(alice)
      await swapHelper.deploy()
    })

    it('Executes the swap', async () => {
      // Alice builds, funds, and signs a swap transaction
      ;({ tx } = await swapHelper.createSwapTx(nftA, nftB))

      // Bob checks the swap transaction with his own computer, whose key signs it
      const bobsSwapHelper = new StaticSwapHelper(bob, swapHelper.mod)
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
})

describe('StaticSwapHelper.checkSwapTx compares the swap with one it builds itself', () => {
  const alice = new Computer({ url, chain, network })
  const bob = new Computer({ url, chain, network })
  const carol = new Computer({ url, chain, network })
  let swapHelperA: StaticSwapHelper
  let swapHelperB: StaticSwapHelper
  let nftHelperA: NftHelper
  let nftHelperB: NftHelper

  // Bob builds and funds a swap of Alice's NFT for his. Alice checks it before she signs.
  async function offer() {
    const nftA = await nftHelperA.mint('a', 'AAA', 'URL')
    const nftB = await nftHelperB.mint('b', 'BBB', 'URL')
    const { tx } = await swapHelperB.createSwapTx(nftA, nftB)
    return tx
  }

  async function expectRefused(tx: any, message: string) {
    try {
      await swapHelperA.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())
      expect.fail('should have thrown')
    } catch (err) {
      expect((err as Error).message).eq(message)
    }
  }

  before(async () => {
    for (const c of [alice, bob, bob]) {
      const { txId } = await c.faucet(3e8)
      await c.waitForIndexed(txId)
    }
    nftHelperA = new NftHelper(alice)
    swapHelperA = new StaticSwapHelper(alice)
    await nftHelperA.deploy()
    await swapHelperA.deploy()
    nftHelperB = new NftHelper(bob, nftHelperA.mod)
    swapHelperB = new StaticSwapHelper(bob, swapHelperA.mod)
  })

  it('returns the objects of the swap it was given', async () => {
    const tx = await offer()
    const { a, b } = await swapHelperA.checkSwapTx(tx, alice.getPublicKey(), bob.getPublicKey())
    expect(a._owners).deep.eq([bob.getPublicKey()])
    expect(b._owners).deep.eq([alice.getPublicKey()])
  })

  it('refuses a swap that sends an object to someone else', async () => {
    const tx = await offer()
    expect(tx.ownerOutputsLength).eq(2)
    tx.updateOutput(0, { scriptPubKey: carol.toScriptPubKey() })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a swap whose data output holds another value', async () => {
    const tx = await offer()
    const data = tx.ownerOutputsLength
    tx.updateOutput(data, { value: tx.outs[data].value + 1000n })
    await expectRefused(tx, 'Unexpected outputs')
  })

  it('refuses a swap under another module', async () => {
    const other = new StaticSwapHelper(bob)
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
