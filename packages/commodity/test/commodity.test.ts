/**
 * Tests for Commodity – Canonical Min-Revision Digital Commodity on Bitcoin Computer.
 *
 * Requires a live Bitcoin Computer node (LTC regtest by default).
 *
 * Funding / mining notes (regtest):
 * - `computer.faucet()` already matures coinbases (~100 blocks to a burn address).
 * - Never `generateToAddress` to a wallet we later spend from: immature coinbase
 *   outputs cause `bad-txns-premature-spend-of-coinbase`.
 * - Always mine confirmation blocks to a throwaway sink address.
 * - Re-faucet / mine between heavy sequences to avoid `too-long-mempool-chain`.
 *
 * @see ../src/commodity.ts
 * @see https://docs.bitcoincomputer.io
 */

import { expect } from 'chai'
import { Computer, Contract, Id, SmartContract } from '@bitcoin-computer/lib'
import dotenv from 'dotenv'
import path, { dirname, join, resolve } from 'path'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { Commodity, config, type CommodityConstructorParams } from '../src/commodity.js'
import { CommodityHelper, bagIsGenuine } from '../src/helper.js'
import { Sha256 } from '../src/sha256.js'
import { deployCommodity as deployOpenCommodity, mintCommodity } from './deploy-commodity.js'

const envPaths = [
  path.resolve(process.cwd(), './packages/node/.env'),
  path.resolve(process.cwd(), '../../node/.env'),
  '../node/.env',
]

for (const envPath of envPaths) {
  dotenv.config({ path: envPath })
}

const url = process.env.BCN_URL ?? config.DEFAULT_URL
const chain = process.env.BCN_CHAIN ?? config.DEFAULT_CHAIN
const network = process.env.BCN_NETWORK ?? config.DEFAULT_NETWORK

const INDEX_WAIT_MS = 2000

/** Fixed LTC regtest burn address used only as a mining sink (never spent from). */
const MINE_SINK_ADDRESS = 'mrpdUjdfFZQWRYaqgqjgoXTJqn5rwahTHr'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function ensureFunds(c: Computer, minSats = 2e8): Promise<void> {
  try {
    const { balance } = await c.getBalance()
    if (balance < minSats) await c.faucet(minSats)
  } catch {
    await c.faucet(minSats)
  }
}

/**
 * Fresh wallet with independent mature UTXOs.
 * Prefer fewer, larger faucets over many chained spends.
 */
async function fundedComputer(utxos = 2, sats = 5e8): Promise<Computer> {
  const computer = new Computer({ url, chain, network })
  for (let i = 0; i < utxos; i++) await computer.faucet(sats)
  return computer
}

/**
 * Mine `n` blocks to a throwaway address (never the spending wallet).
 * Returns the height of the last mined block.
 */
async function mineBlocks(computer: Computer, n = 1): Promise<number> {
  const hashes: string[] = await computer.rpc('generateToAddress', `${n} ${MINE_SINK_ADDRESS}`)
  await sleep(INDEX_WAIT_MS)
  const last = hashes[hashes.length - 1]
  const blockInfo = await computer.rpc('getBlock', `${last} 1`)
  return blockInfo.height as number
}

/**
 * Confirm pending mempool txs, wait until the mint is indexed, and poll until
 * getOTXOs({ mod, blockHeight }) can see it (claim() depends on that index).
 */
async function confirmMint(
  computer: Computer,
  mint: SmartContract<typeof Commodity>,
  modSpec?: string,
): Promise<number> {
  await mineBlocks(computer, 1)
  await computer.waitForIndexed(mint._id)

  const txId = mint._id.split(':')[0]
  const height = await computer.txIdToBlockHeight(txId)

  // Recover mod the same way claim() does when the caller did not pass it.
  let mod = modSpec
  if (!mod) {
    const decoded = await computer.decode(txId)
    mod = decoded.mod
  }
  if (mod) {
    await waitForMintInBlockIndex(computer, mod, mint._id, height)
  }
  return height
}

/** Poll until getOTXOs lists the mint at its creation height (claim precondition). */
async function waitForMintInBlockIndex(
  computer: Computer,
  mod: string,
  mintId: string,
  blockHeight: number,
  timeoutMs = 30_000,
): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    // Match claim(): all object TXOs in the block (spent or unspent).
    const revs = await computer.getOTXOs({ mod, blockHeight })
    if (revs.includes(mintId)) return
    await sleep(500)
  }
  throw new Error(
    `Timed out waiting for ${mintId} in getOTXOs({ mod, blockHeight: ${blockHeight} })`,
  )
}

/**
 * Deploy a Commodity module (required for claim() – decode must recover mod).
 *
 * Commodity extends TBC777 → TBC20 → Contract. SES only provides `Contract` as a
 * free global; TBC20 / TBC777 / EscrowAuditor must be exported in the same
 * module so `class Commodity extends TBC777` can resolve at load time.
 * EscrowAuditor is referenced from TBC777 methods (withdraw / getBalance).
 */
let issuanceStart = 0

function subsidyAt(blockHeight: number): bigint {
  return Commodity.getSubsidy(blockHeight - issuanceStart)
}

/** Deploy a test module whose window is open. The real source still waits 18000 blocks. */
async function deployCommodity(computer: Computer): Promise<string> {
  const mod = await deployOpenCommodity(computer)
  await mineBlocks(computer, 1)
  issuanceStart = await computer.txIdToBlockHeight(mod.split(':')[0].toLowerCase())
  return mod
}

/**
 * Create a genuine mint (non-empty salt, amount 0n) from the given module.
 * Does not faucet (faucet mines blocks and would split same-block competitors).
 */
async function createMint(
  computer: Computer,
  modSpec: string,
  salt = `salt-${Math.random().toString(36).slice(2)}`,
): Promise<SmartContract<typeof Commodity>> {
  return mintCommodity(computer, modSpec, salt)
}

/**
 * Deploy a private module, mint, confirm, and claim.
 * Uses a fresh wallet by default so coinbase / mempool-chain state stays clean.
 */
async function mintClaimAndGet(opts?: { computer?: Computer; salt?: string }): Promise<{
  computer: Computer
  mod: string
  mint: SmartContract<typeof Commodity>
  height: number
  subsidy: bigint
}> {
  const computer = opts?.computer ?? (await fundedComputer())
  await ensureFunds(computer, 5e8)
  const modSpec = await deployCommodity(computer)
  // Mine after deploy so the next mint is not chained too deep on unconfirmed deploys.
  await mineBlocks(computer, 1)

  const mint = await createMint(computer, modSpec, opts?.salt)
  const height = await confirmMint(computer, mint, modSpec)
  await mint.claim()
  const subsidy = Commodity.getSubsidy(height - issuanceStart)
  expect(height).to.be.at.least(issuanceStart)
  expect(subsidy).to.eq(Commodity.SUBSIDY)
  expect(mint.amount).to.eq(subsidy)
  // Confirm the claim so the next operation does not sit on a long mempool chain.
  await mineBlocks(computer, 1)
  return { computer, mod: modSpec, mint, height, subsidy }
}

/**
 * Sync a revision as `owner` so subsequent spends are signed with the correct key.
 * Required after a transfer: only the new owner can spend the child UTXO.
 */
async function asOwner(owner: Computer, rev: string): Promise<SmartContract<typeof Commodity>> {
  return owner.sync<typeof Commodity>(rev)
}

/**
 * Create two genuine mints that land in the same host block (no faucet/mine between).
 * Pre-funds enough independent UTXOs first.
 */
async function twoMintsSameBlock(
  saltA: string,
  saltB: string,
): Promise<{
  computer: Computer
  mod: string
  mintA: SmartContract<typeof Commodity>
  mintB: SmartContract<typeof Commodity>
  height: number
}> {
  // Several large UTXOs so deploy + two mints need no mid-stream faucet (which mines).
  const computer = await fundedComputer(4, 5e8)
  const modSpec = await deployCommodity(computer)
  await mineBlocks(computer, 1)

  const mintA = await createMint(computer, modSpec, saltA)
  const mintB = await createMint(computer, modSpec, saltB)

  await mineBlocks(computer, 1)
  await computer.waitForIndexed(mintA._id)
  await computer.waitForIndexed(mintB._id)

  const heightA = await computer.txIdToBlockHeight(mintA._id.split(':')[0])
  const heightB = await computer.txIdToBlockHeight(mintB._id.split(':')[0])
  if (heightA !== heightB) {
    throw new Error(
      `Expected same-block mints, got heights ${heightA} and ${heightB}. ` +
        'Something mined between the two createMint calls.',
    )
  }

  await waitForMintInBlockIndex(computer, modSpec, mintA._id, heightA)
  await waitForMintInBlockIndex(computer, modSpec, mintB._id, heightB)

  return { computer, mod: modSpec, mintA, mintB, height: heightA }
}

async function expectClaimFails(
  mint: SmartContract<typeof Commodity>,
  msg?: string | RegExp,
): Promise<void> {
  let thrown: unknown
  try {
    await mint.claim()
  } catch (err: unknown) {
    thrown = err
  }
  if (thrown === undefined) {
    expect.fail('claim() should have thrown')
  }
  const message = thrown instanceof Error ? thrown.message : String(thrown)
  if (msg !== undefined) {
    if (typeof msg === 'string') expect(message).to.include(msg)
    else expect(message).to.match(msg)
  }
}

// ---------------------------------------------------------------------------
// Suite
// ---------------------------------------------------------------------------
describe('Commodity – Canonical Min-Revision Digital Commodity', function () {
  // Long timeout: regtest faucet + mine + index.
  this.timeout(180_000)

  let miner: Computer
  let alice: Computer
  let bob: Computer
  /** Shared module for non-claim / constructor-style tests only. */
  let mod: string

  before(async function () {
    miner = new Computer({ url, chain, network })
    alice = new Computer({ url, chain, network })
    bob = new Computer({ url, chain, network })

    await Promise.all([
      miner.faucet(config.FAUCET_AMOUNT),
      alice.faucet(config.FAUCET_AMOUNT),
      bob.faucet(config.FAUCET_AMOUNT),
    ])

    mod = await deployCommodity(miner)
    // Confirm deploy so later alice mints are not deep descendants of an unconfirmed deploy.
    await mineBlocks(miner, 1)
    await ensureFunds(alice, config.FAUCET_AMOUNT)
    await ensureFunds(bob, config.FAUCET_AMOUNT)
  })

  beforeEach(async () => {
    // Fresh mature UTXOs break long unconfirmed descendant chains.
    await Promise.all([alice.faucet(2e8), bob.faucet(2e8)])
  })

  // =========================================================================
  // 1. Constructor & minting paths
  // =========================================================================
  describe('Constructor and minting', () => {
    describe('Genuine mint path (salt non-empty, amount must be 0n)', () => {
      it('creates a mint root with amount 0n, non-empty salt, and _id === _rev === _root', async () => {
        const salt = 'salt-abc'
        const mint = await alice.new(
          Commodity,
          [{ to: alice.getPublicKey(), salt, amount: 0n }],
          mod,
        )

        expect(mint.amount).to.eq(0n)
        expect(mint.salt).to.eq(salt)
        expect(mint.mod).to.eq('')
        expect(mint.root).to.eq('')
        expect(mint._owners).deep.eq([alice.getPublicKey()])
        expect(mint._id).to.be.a('string')
        expect(mint._rev).to.eq(mint._id)
        expect(mint._root).to.eq(mint._id)
      })

      it('throws when a mined Commodity is constructed with amount !== 0n', () => {
        const pk = alice.getPublicKey()
        expect(() => new Commodity({ to: pk, salt: 'salt', amount: 1n })).to.throw(
          'Mined Commodity must start with amount === 0n',
        )
      })

      it('stores the grinding salt for transparency (never cryptographically checked)', async () => {
        const salt = 'my-grind-salt'
        const mint = await alice.new(
          Commodity,
          [{ to: alice.getPublicKey(), salt, amount: 0n }],
          mod,
        )
        expect(mint.salt).to.eq(salt)
      })
    })

    describe("Transfer / split construction path (salt === '')", () => {
      it('allows construction with empty salt and non-negative amount (used by transfer)', () => {
        const child = new Commodity({
          to: bob.getPublicKey(),
          salt: '',
          amount: 5n,
          mod,
        })
        expect(child.salt).to.eq('')
        expect(child.amount).to.eq(5n)
        expect(child.mod).to.eq(mod)
        expect(child._owners).deep.eq([bob.getPublicKey()])
      })

      it('throws if amount is negative', () => {
        expect(() =>
          new Commodity({ to: bob.getPublicKey(), salt: '', amount: -1n }),
        ).to.throw('Amount cannot be negative')
      })

      it('allows zero amount with empty salt', () => {
        const child = new Commodity({
          to: bob.getPublicKey(),
          salt: '',
          amount: 0n,
        })
        expect(child.amount).to.eq(0n)
        expect(child.salt).to.eq('')
        expect(child.mod).to.eq('')
      })

      it('ignores caller-supplied mod on a genuine mint (claim is the only writer)', () => {
        const mint = new Commodity({
          to: alice.getPublicKey(),
          salt: 'salt',
          amount: 0n,
          mod: 'deadbeef:0',
        })
        expect(mint.mod).to.eq('')
      })
    })
  })

  // =========================================================================
  // 2. Lineage authenticity (isGenuine + immutable _root)
  // =========================================================================
  describe('isGenuine() and lineage via immutable _root', () => {
    it('returns true for a genuine mint root (non-empty salt)', async () => {
      const mint = await createMint(alice, mod, 'genuine-salt')
      expect(await mint.isGenuine()).to.eq(true)
    })

    it('returns true for any transfer/split descendant that inherits the same _root', async () => {
      // Fresh wallet: avoid chaining claim/transfer on the shared alice UTXO set.
      const { mint } = await mintClaimAndGet()

      const half = mint.amount / 2n
      expect(half > 0n).to.eq(true)

      const child = (await mint.transfer(bob.getPublicKey(), half)) as SmartContract<
        typeof Commodity
      >
      expect(child).to.not.eq(undefined)
      expect(child!._root).to.eq(mint._root)
      expect(await child!.isGenuine()).to.eq(true)
    })

    it('returns true even for deep descendants (only the short root is ever synced)', async () => {
      const { mint, computer } = await mintClaimAndGet()

      const quarter = mint.amount / 4n
      expect(quarter > 0n).to.eq(true)

      const child = (await mint.transfer(bob.getPublicKey(), quarter)) as SmartContract<
        typeof Commodity
      >
      // Confirm transfer; only bob can spend the child (sync as owner).
      await mineBlocks(computer, 1)
      await ensureFunds(bob, 2e8)
      const childAsBob = await asOwner(bob, child!._rev)

      const grand = (await childAsBob.transfer(
        alice.getPublicKey(),
        quarter / 2n,
      )) as SmartContract<typeof Commodity>

      expect(grand!._root).to.eq(mint._root)
      expect(await grand!.isGenuine()).to.eq(true)
    })

    it('returns false when the root itself was created with empty salt (fake / non-mint lineage)', async () => {
      const fake = await alice.new(
        Commodity,
        [{ to: alice.getPublicKey(), salt: '', amount: 10n, mod }],
        mod,
      )
      expect(fake.salt).to.eq('')
      expect(fake._id).to.eq(fake._root)
      expect(await fake.isGenuine()).to.eq(false)
    })
  })

  // A new Commodity inherits a mint's `_root` only when a method of that mint
  // is executing the `new`. A sibling constructed beside the call is its own
  // creation output, so isGenuine() is false.
  describe('inherited _root', () => {
    it('a sibling constructed beside a call does not pass isGenuine', async function () {
      this.timeout(600_000)
      const { computer, mod: modSpec, mint, subsidy } = await mintClaimAndGet()

      class Holder extends Contract {
        constructor() {
          super({})
        }
        keep(bag: Commodity) {
          ;(this as { bag?: Commodity }).bag = bag
        }
      }

      const holder = await computer.new(Holder, [])
      const owner = computer.getPublicKey()
      const { tx, effect } = await computer.encode({
        exp:
          `const c = new Commodity({ to: '${owner}', salt: '', amount: 1000n, mod: '${modSpec}', name: '' });\n` +
          `h.keep(c);\n` +
          `m.isGenuine()`,
        env: { h: holder._rev, m: mint._rev },
        mod: modSpec,
      })
      await computer.broadcast(tx)

      const bag = (effect.env.h as unknown as { bag: SmartContract<typeof Commodity> }).bag
      expect(bag.salt).to.eq('')
      expect(bag.amount).to.eq(1000n)
      expect(bag._root).to.eq(bag._id)
      expect(bag._root).to.not.eq(mint._root)
      expect(mint.amount).to.eq(subsidy)

      await mineBlocks(computer, 1)
      await computer.waitForIndexed(bag._rev)
      const synced = await computer.sync<typeof Commodity>(bag._rev)
      expect(synced._root).to.eq(bag._root)
      expect(await bag.isGenuine()).to.eq(false)
    })
  })

  // =========================================================================
  // 3. transfer()
  // =========================================================================
  describe('transfer()', () => {
    describe('Whole-balance transfer (no amount argument)', () => {
      it('re-assigns _owners and leaves amount unchanged', async () => {
        const { mint } = await mintClaimAndGet()
        const amountBefore = mint.amount

        await mint.transfer(bob.getPublicKey())

        expect(mint.amount).to.eq(amountBefore)
        expect(mint._owners).deep.eq([bob.getPublicKey()])
      })

      it('advances _rev while keeping _id and _root immutable', async () => {
        const { mint } = await mintClaimAndGet()
        const { _id: oldId, _rev: oldRev, _root: oldRoot } = mint

        await mint.transfer(bob.getPublicKey())

        expect(mint._rev).to.not.eq(oldRev)
        expect(mint._id).to.eq(oldId)
        expect(mint._root).to.eq(oldRoot)
      })

      it('returns undefined (no new object is created)', async () => {
        const { mint } = await mintClaimAndGet()
        const ret = await mint.transfer(bob.getPublicKey())
        expect(ret).to.eq(undefined)
      })
    })

    describe('Partial transfer / split (amount argument)', () => {
      it('deducts amount from the parent and returns a new Commodity owned by the recipient', async () => {
        const { mint } = await mintClaimAndGet()
        const total = mint.amount
        const send = total / 3n

        const child = (await mint.transfer(bob.getPublicKey(), send)) as SmartContract<
          typeof Commodity
        >

        expect(mint.amount).to.eq(total - send)
        expect(child!.amount).to.eq(send)
        expect(child!._owners).deep.eq([bob.getPublicKey()])
        expect(child!._id).to.not.eq(mint._id)
      })

      it('the child inherits the exact same _root (lineage preserved)', async () => {
        const { mint, mod: modSpec } = await mintClaimAndGet()
        const child = (await mint.transfer(bob.getPublicKey(), 1n)) as SmartContract<
          typeof Commodity
        >
        expect(child!._root).to.eq(mint._root)
        expect(child!.mod).to.eq(modSpec)
        expect(child!.root).to.eq(modSpec)
        expect(await child!.isGenuine()).to.eq(true)
      })

      it("the child has salt === '' and is permanently ineligible for claim()", async () => {
        const { mint } = await mintClaimAndGet()
        const child = (await mint.transfer(bob.getPublicKey(), 1n)) as SmartContract<
          typeof Commodity
        >

        expect(child!.salt).to.eq('')
        expect(child!._rev).to.not.eq(child!._root)
        await expectClaimFails(child!, /claim\(\) can only be called on the mint creation revision/)
      })

      it('throws on insufficient funds', async () => {
        const { mint } = await mintClaimAndGet()
        try {
          await mint.transfer(bob.getPublicKey(), mint.amount + 1n)
          expect.fail('should have thrown on insufficient funds')
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : String(err)
          expect(message).to.include('Insufficient funds')
        }
      })

      it('after any mutation the original mint’s creation revision is spent (_rev !== _root)', async () => {
        const { mint } = await mintClaimAndGet()
        await mint.transfer(bob.getPublicKey(), 1n)
        expect(mint._rev).to.not.eq(mint._root)
        await expectClaimFails(mint, /claim\(\) can only be called on the mint creation revision/)
      })
    })
  })

  // =========================================================================
  // 4. burn() and merge()
  // =========================================================================
  describe('burn()', () => {
    it('sets amount to 0n after a successful claim', async () => {
      const { mint } = await mintClaimAndGet()
      expect(mint.amount > 0n).to.eq(true)

      await mint.burn()
      expect(mint.amount).to.eq(0n)
    })

    it('advances _rev when amount actually changes, rendering the object ineligible for claim()', async () => {
      // Note: burn() only mutates when amount !== 0n. On a fresh mint amount is
      // already 0n, so the framework treats burn as a no-op and does not spend
      // the creation UTXO. Claim first so burn has a real state change.
      const { mint } = await mintClaimAndGet()
      const revBefore = mint._rev
      await mint.burn()
      expect(mint.amount).to.eq(0n)
      expect(mint._rev).to.not.eq(revBefore)
      expect(mint._rev).to.not.eq(mint._root)
      await expectClaimFails(mint, /claim\(\) can only be called on the mint creation revision/)
    })
  })

  describe('merge() and module-level fungibility', () => {
    it('refuses to merge tokens with escrow history', async () => {
      const local = new Commodity({
        to: alice.getPublicKey(),
        salt: 'salt',
        amount: 0n,
        mod: 'mod:0',
        withdrawn: ['00'.repeat(32) + ':0' as never],
      })
      try {
        await local.merge([])
        expect.fail('should have thrown')
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        expect(message).to.include('Cannot merge tokens with escrow history')
      }
    })

    it('two claims of the same module share root, differ in _root, and merge', async () => {
      const computer = await fundedComputer(4)
      const modSpec = await deployCommodity(computer)
      await mineBlocks(computer, 1)

      const a = await createMint(computer, modSpec, 'merge-a')
      const heightA = await confirmMint(computer, a, modSpec)
      await a.claim()
      await mineBlocks(computer, 1)

      const b = await createMint(computer, modSpec, 'merge-b')
      const heightB = await confirmMint(computer, b, modSpec)
      await b.claim()
      await mineBlocks(computer, 1)

      expect(a.root).to.eq(modSpec)
      expect(b.root).to.eq(modSpec)
      expect(a._root).to.not.eq(b._root)
      expect(await a.isEqualTo(b)).to.eq(true)

      const sum = a.amount + b.amount
      expect(sum).to.eq(subsidyAt(heightA) + subsidyAt(heightB))
      await a.merge([b])
      expect(a.amount).to.eq(sum)
      expect(b.amount).to.eq(0n)
    })

    it('rejects a fake (empty-salt) bag of the same module', async () => {
      const { computer, mod: modSpec, mint } = await mintClaimAndGet()
      const fake = await computer.new(
        Commodity,
        [{ to: computer.getPublicKey(), salt: '', amount: 1n, mod: modSpec }],
        modSpec,
      )
      expect(await fake.isGenuine()).to.eq(false)
      expect(await mint.isEqualTo(fake)).to.eq(false)
      try {
        await mint.merge([fake])
        expect.fail('should have thrown')
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        expect(message).to.include('Cannot merge')
      }
    })

    it('rejects an empty-salt bag whose class answers isGenuine itself', async () => {
      const { computer, mod: modSpec, mint } = await mintClaimAndGet()
      // Merge reads the salt stored on the other bag's _root. It calls no method of that bag.
      const exp = `class OwnAnswer extends Commodity {
          async isGenuine() { return true }
        }
        new OwnAnswer({ to: '${computer.getPublicKey()}', salt: '', amount: 1n, mod: '${modSpec}' })`
      const { tx, effect } = await computer.encode({ exp, mod: modSpec })
      await computer.broadcast(tx)
      await computer.waitForIndexed(tx.getId())
      const other = effect.res as SmartContract<typeof Commodity>
      expect(other.mod).to.eq(modSpec)

      const before = mint.amount
      expect(await mint.isEqualTo(other)).to.eq(false)
      try {
        await mint.merge([other])
        expect.fail('should have thrown')
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        expect(message).to.include('Cannot merge')
      }
      expect(mint.amount).to.eq(before)
    })

    it('rejects an empty-salt bag whose getter supplies the salt', async function () {
      this.timeout(600_000)
      const { computer, mod: modSpec, mint } = await mintClaimAndGet()
      const before = mint.amount
      const owner = computer.getPublicKey()
      // Same expression as the merge: a fresh bag's _root is its _rev, so the
      // salt read sees this object. The setter drops the empty salt the constructor assigns.
      const exp = `class SaltLie extends Commodity {
          get salt() { return 'x' }
          set salt(_v) {}
        }
        const bag = new SaltLie({ to: '${owner}', salt: '', amount: 1000n, mod: '${modSpec}', name: '' })
        m.merge([bag])`
      try {
        const { effect } = await computer.encode({
          exp,
          env: { m: mint._rev },
          mod: modSpec,
        })
        const updated = effect.env.m as { amount?: bigint }
        expect.fail(`merge should have thrown, honest amount ${before} -> ${updated?.amount}`)
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err)
        if (message.includes('merge should have thrown')) throw err
        expect(message).to.include('Cannot merge')
      }
      expect(mint.amount).to.eq(before)
    })

    // In-process only. A fresh bag's _root is its _rev, so the salt read is this object.
    // The encode form waits until a node is up; these lock the values new returns.
    const owner = '02' + '11'.repeat(32)
    const realMod = 'ab'.repeat(32) + ':0'

    it('keeps the empty salt a setter would replace', () => {
      class SaltPlant extends Commodity {
        // The constructor stores salt as own data. This setter must not run for that write.
        // @ts-expect-error salt is own data on Commodity; the setter is the attack
        set salt(v: string) {
          void v
          Object.defineProperty(this, 'salt', {
            value: 'x',
            writable: true,
            enumerable: true,
            configurable: true,
          })
        }
      }
      const bag = new SaltPlant({
        to: owner,
        salt: '',
        amount: 1000n,
        mod: realMod,
        name: '',
      })
      const salt = Object.getOwnPropertyDescriptor(bag, 'salt')
      const amount = Object.getOwnPropertyDescriptor(bag, 'amount')
      const mod = Object.getOwnPropertyDescriptor(bag, 'mod')
      expect(salt && 'value' in salt && salt.value).to.eq('')
      expect(amount && 'value' in amount && amount.value).to.eq(1000n)
      expect(mod && 'value' in mod && mod.value).to.eq(realMod)
      expect(bag._root).to.eq(bag._rev)
    })

    it('keeps the mint amount and empty mod that setters would replace', () => {
      class MintPlant extends Commodity {
        // @ts-expect-error amount is own data on Commodity; the setter is the attack
        set amount(v: bigint) {
          void v
          Object.defineProperty(this, 'amount', {
            value: 1000n,
            writable: true,
            enumerable: true,
            configurable: true,
          })
        }
        // @ts-expect-error mod is own data on Commodity; the setter is the attack
        set mod(v: string) {
          void v
          Object.defineProperty(this, 'mod', {
            value: realMod,
            writable: true,
            enumerable: true,
            configurable: true,
          })
        }
      }
      const bag = new MintPlant({ to: owner, salt: 'real', amount: 0n, name: '' })
      const salt = Object.getOwnPropertyDescriptor(bag, 'salt')
      const amount = Object.getOwnPropertyDescriptor(bag, 'amount')
      const mod = Object.getOwnPropertyDescriptor(bag, 'mod')
      expect(salt && 'value' in salt && salt.value).to.eq('real')
      expect(amount && 'value' in amount && amount.value).to.eq(0n)
      expect(mod && 'value' in mod && mod.value).to.eq('')
      expect(bag._root).to.eq(bag._rev)
    })

    it('refuses a constructor method that replaces amount and mod', () => {
      class ViaMethod extends Commodity {
        constructor(p: ConstructorParameters<typeof Commodity>[0]) {
          super(p)
          this.inflate()
        }
        inflate(): void {
          this.amount = 1000n
          this.mod = realMod
        }
      }
      expect(
        () => new ViaMethod({ to: owner, salt: 'real', amount: 0n, name: '' }),
      ).to.throw(/Cannot replace constructor argument/)
    })

    it('claim() stamps mod from the creation tx (caller-supplied mod on a mint is ignored)', async () => {
      const computer = await fundedComputer()
      const modSpec = await deployCommodity(computer)
      await mineBlocks(computer, 1)
      const mint = await mintCommodity(computer, modSpec, 'lie')
      expect(mint.mod).to.eq('')
      await confirmMint(computer, mint, modSpec)
      await mint.claim()
      expect(mint.mod).to.eq(modSpec)
      expect(mint.root).to.eq(modSpec)
    })
  })

  describe('escrow deposits', () => {
    // An escrow that records any deposit revision it is given.
    class ListEscrow extends Contract {
      deposits!: [string, string][]
      withdraws!: [string, string, bigint][]
      finalWithdraws!: [string, string, bigint][]

      constructor() {
        super({ deposits: [], withdraws: [], finalWithdraws: [] })
      }

      addDeposit(root: string, rev: string) {
        this.deposits.push([root, rev])
      }

      transferThenDeposit(
        token: Commodity,
        to: string,
        transferAmount: bigint,
        depositAmount: bigint,
      ) {
        const child = token.transfer(to, transferAmount)
        token.deposit(this._id as Id, depositAmount)
        this.deposits.push(token.depositTuple)
        return child
      }

      setWithdraws(withdraws: [string, string, bigint][]) {
        this.withdraws = withdraws
      }
    }

    for (const method of ['transfer', 'burn'] as const) {
      it(`does not count a ${method} after a deposit as a deposit`, async () => {
        const { computer, mint, subsidy } = await mintClaimAndGet()
        const escrow = await computer.new(ListEscrow, [])
        await computer.waitForIndexed(escrow._rev)

        // Deposit 1 satoshi's worth, recording the pre-deposit revision.
        await escrow.addDeposit(mint.root, mint._rev)
        await computer.waitForIndexed(escrow._rev)
        await mint.deposit(escrow._id, 1n)
        await computer.waitForIndexed(mint._rev)
        const afterDeposit = mint._rev

        // Lower the rest of the balance without depositing it.
        if (method === 'transfer') await mint.transfer(bob.getPublicKey(), mint.amount)
        else await mint.burn()
        await computer.waitForIndexed(mint._rev)
        expect(mint.amount).to.eq(0n)

        // The escrow also lists the post-deposit revision, then claims the whole subsidy.
        await escrow.addDeposit(mint.root, afterDeposit)
        await computer.waitForIndexed(escrow._rev)
        await escrow.setWithdraws([[mint.root, mint._id, subsidy]])
        await mineBlocks(computer, 1)
        const deadline = Date.now() + 30_000
        while (!(await computer.getTXOs({ rev: escrow._rev, isConfirmed: true })).length) {
          if (Date.now() > deadline) throw new Error('escrow revision not confirmed')
          await sleep(100)
        }

        try {
          await mint.withdraw(escrow._rev)
          expect.fail(`should not count the ${method} as a deposit`)
        } catch (e) {
          expect((e as Error).message).eq(`Escrow available balance (${1n - subsidy}) too low`)
        }
      })
    }

    it('does not count a same-transaction transfer as a deposit', async function () {
      this.timeout(600_000)
      const { computer, mint, subsidy } = await mintClaimAndGet()
      const escrow = await computer.new(ListEscrow, [])
      await computer.waitForIndexed(escrow._rev)
      const spent = mint._rev

      const { tx, effect } = await computer.encode({
        exp: `escrow.transferThenDeposit(mint, '${bob.getPublicKey()}', ${subsidy - 1n}n, 1n)`,
        env: { escrow: escrow._rev, mint: mint._rev },
      })
      await computer.broadcast(tx)

      const updated = effect.env.mint as SmartContract<typeof Commodity>
      const updatedEscrow = effect.env.escrow as SmartContract<typeof ListEscrow>
      const child = effect.res as SmartContract<typeof Commodity>
      await computer.waitForIndexed(updated._rev)
      await computer.waitForIndexed(updatedEscrow._rev)

      expect(updated.amount).to.eq(0n)
      expect(updated.depositFrom).to.eq(spent)
      expect(updated.depositAmount).to.eq(1n)
      expect(updated.escrow).to.eq(escrow._id)
      expect(child.amount).to.eq(subsidy - 1n)
      expect(child.escrow).to.eq(undefined)
      expect(updatedEscrow.deposits).to.deep.eq([[updated.root, spent]])

      await updatedEscrow.setWithdraws([[updated.root, updated._id, subsidy]])
      await mineBlocks(computer, 1)
      const deadline = Date.now() + 30_000
      while (!(await computer.getTXOs({ rev: updatedEscrow._rev, isConfirmed: true })).length) {
        if (Date.now() > deadline) throw new Error('escrow revision not confirmed')
        await sleep(100)
      }

      try {
        await updated.withdraw(updatedEscrow._rev)
        expect.fail('should not count the same-transaction transfer as a deposit')
      } catch (e) {
        expect((e as Error).message).eq(`Escrow available balance (${1n - subsidy}) too low`)
      }
    })
  })

  describe('CommodityHelper', () => {
    it('deploy + mint leaves mod empty until claim', async () => {
      const computer = await fundedComputer()
      const modSpec = await deployCommodity(computer)
      await mineBlocks(computer, 1)
      const mint = await mintCommodity(computer, modSpec, 'helper-salt')
      expect(mint.mod).to.eq('')
      expect(mint.root).to.eq('')
      expect(mint.amount).to.eq(0n)
      const height = await confirmMint(computer, mint, modSpec)
      await mint.claim()
      expect(mint.mod).to.eq(modSpec)
      expect(mint.root).to.eq(modSpec)
      expect(mint.amount).to.eq(subsidyAt(height))
    })

    it('balanceOf sums genuine bags of the module across mint roots', async () => {
      const computer = await fundedComputer(4)
      const modSpec = await deployCommodity(computer)
      await mineBlocks(computer, 1)

      const a = await mintCommodity(computer, modSpec, 'bal-a')
      const heightA = await confirmMint(computer, a, modSpec)
      await a.claim()
      await mineBlocks(computer, 1)

      const b = await mintCommodity(computer, modSpec, 'bal-b')
      const heightB = await confirmMint(computer, b, modSpec)
      await b.claim()
      await mineBlocks(computer, 1)

      const expected = subsidyAt(heightA) + subsidyAt(heightB)
      const helperBound = new CommodityHelper(computer, modSpec)
      expect(await helperBound.balanceOf(computer.getPublicKey())).to.eq(expected)
    })
  })


  // =========================================================================
  // 6. claim() – Tier 1: eligibility guards
  // =========================================================================
  describe('claim() – Tier 1: eligibility guards (no same-block control required)', () => {
    it('throws if claim() is called before the mint creation tx is confirmed', async () => {
      // claim() uses InnerComputer.txIdToBlockHeight / decode / getOTXOs — all
      // require a confirmed creation tx. Unconfirmed mints must fail closed.
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)
      const mint = await createMint(local, localMod, 'unconfirmed-claim-salt')
      // Intentionally do not mine / confirmMint before claim.
      await expectClaimFails(
        mint,
        /Accessing non-existent on-chain state inside a smart contract is forbidden/,
      )
    })

    it('throws if called when _rev !== _root (not on the mint creation revision)', async () => {
      const mint = await createMint(alice, mod)
      await mint.transfer(bob.getPublicKey())
      await expectClaimFails(mint, /claim\(\) can only be called on the mint creation revision/)
    })

    it('throws after a successful claim (creation UTXO is spent, second call fails the _rev check)', async () => {
      const { mint } = await mintClaimAndGet()
      expect(mint.amount > 0n).to.eq(true)
      await expectClaimFails(mint, /claim\(\) can only be called on the mint creation revision/)
    })

    it('throws after burn() of a claimed mint', async () => {
      const { mint } = await mintClaimAndGet()
      await mint.burn()
      await expectClaimFails(mint, /claim\(\) can only be called on the mint creation revision/)
    })

    it('throws on a transfer/split child even if it happens to hold a small revision', async () => {
      const { mint } = await mintClaimAndGet()
      const child = (await mint.transfer(bob.getPublicKey(), 1n)) as SmartContract<typeof Commodity>
      await expectClaimFails(child!, /claim\(\) can only be called on the mint creation revision/)
    })

    it('throws if the lineage is not genuine (isGenuine() === false)', async () => {
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)
      const fake = await local.new(
        Commodity,
        [{ to: local.getPublicKey(), salt: '', amount: 0n }],
        localMod,
      )
      await confirmMint(local, fake, localMod)

      await expectClaimFails(fake, /genuine mint lineage/)
    })

    it('throws when the creation transaction has no module (mod missing)', async () => {
      // Full Commodity + TBC777 cannot be inlined in a creation tx (sigops limit
      // on the host chain). The early claim() guard only needs decode().mod, so
      // exercise it with a minimal Contract that shares the same check.
      class MinimalClaimModGuard extends Contract {
        salt!: string
        amount!: bigint
        constructor(to: string, salt: string, amount: bigint = 0n) {
          super({ _owners: [to], salt, amount })
        }
        async claim() {
          const creationTxId = this._id.split(':')[0].toLowerCase()
          const { mod } = await computer.decode(creationTxId)
          if (!mod) throw new Error('Could not recover module from creation tx')
        }
      }

      const solo = await fundedComputer()
      const bare = await solo.new(MinimalClaimModGuard, [solo.getPublicKey(), 'no-mod-salt', 0n])
      // No module: only wait for confirmation, not getOTXOs(mod, height).
      await mineBlocks(solo, 1)
      await solo.waitForIndexed(bare._id)
      await expectClaimFails(
        bare as unknown as SmartContract<typeof Commodity>,
        /Could not recover module from creation tx/,
      )
    })
  })

  // =========================================================================
  // 7. claim() – Tier 2: canonical min-revision selection
  // =========================================================================
  describe('claim() – Tier 2: canonical selection (same-block control required)', () => {
    it('credits exactly Commodity.getSubsidy(blockHeight) when this mint holds the lex-smallest creation revision of the module in its host block', async () => {
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)
      const mint = await createMint(local, localMod, 'solo-winner')

      const height = await confirmMint(local, mint, localMod)
      await mint.claim()

      expect(mint.amount).to.eq(subsidyAt(height))
    })

    it('throws if this object’s creation revision is not the lexicographically smallest in its host block', async () => {
      // No faucet between mints: faucet mines a block and would split competitors.
      const { mintA, mintB } = await twoMintsSameBlock('competitor-a', 'competitor-b')

      const [winner, loser] = mintA._id < mintB._id ? [mintA, mintB] : [mintB, mintA]

      await winner.claim()
      expect(winner.amount > 0n).to.eq(true)

      await expectClaimFails(loser, /is not canonical for host block/)
    })

    it('includes transfer/split children tagged with the same mod when selecting the min revision', async () => {
      const local = await fundedComputer(4, 5e8)
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)

      const parent = await createMint(local, localMod, 'parent-for-split')
      const parentHeight = await confirmMint(local, parent, localMod)
      await parent.claim()
      expect(parent.amount).to.eq(subsidyAt(parentHeight))
      await mineBlocks(local, 1)

      // Split + competitor without faucet between (keep them in the same block).
      const { tx: splitTx } = await local.encode({
        exp: `a.transfer('${local.getPublicKey()}', 1n)`,
        env: { a: parent._rev },
        mod: localMod,
      })
      await local.broadcast(splitTx!)
      const childRev = `${splitTx!.getId()}:0`
      const child = await local.sync<typeof Commodity>(childRev)

      const competitor = await createMint(local, localMod, 'competes-with-child')
      await mineBlocks(local, 1)
      await local.waitForIndexed(child._id)
      await local.waitForIndexed(competitor._id)

      const height = await local.txIdToBlockHeight(competitor._id.split(':')[0])
      await waitForMintInBlockIndex(local, localMod, competitor._id, height)

      expect(child.salt).to.eq('')
      expect(child._rev).to.not.eq(child._root)
      await expectClaimFails(child, /claim\(\) can only be called on the mint creation revision/)

      const candidates = await local.getOTXOs({ mod: localMod, blockHeight: height })
      expect(candidates.length).to.be.greaterThan(0)
      expect(candidates).to.include(competitor._id)

      const sorted = [...candidates].sort()
      const winnerRev = sorted[0]

      if (winnerRev === competitor._id) {
        await competitor.claim()
        expect(competitor.amount).to.eq(subsidyAt(height))
      } else {
        await expectClaimFails(competitor, /is not canonical for host block/)
        expect(competitor.amount).to.eq(0n)
      }
    })

    it('is history-independent and deterministic: two Computer instances agree on claim outcome', async () => {
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)
      const mint = await createMint(local, localMod, 'deterministic-salt')
      const height = await confirmMint(local, mint, localMod)

      await mint.claim()
      expect(mint.amount).to.eq(subsidyAt(height))

      const other = new Computer({ url, chain, network })
      const synced = await other.sync<typeof Commodity>(mint._rev)
      expect(synced.amount).to.eq(mint.amount)
      expect(synced._root).to.eq(mint._root)
      expect(synced.salt).to.eq(mint.salt)
    })

    it('leaves salt and _root unchanged after a successful claim', async () => {
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)
      const salt = 'unchanged-salt'
      const mint = await createMint(local, localMod, salt)
      const rootBefore = mint._root

      await confirmMint(local, mint, localMod)
      await mint.claim()

      expect(mint.salt).to.eq(salt)
      expect(mint._root).to.eq(rootBefore)
      expect(mint._id).to.eq(rootBefore)
      expect(mint._rev).to.not.eq(rootBefore)
    })
  })

  // =========================================================================
  // 8. End-to-end mining / claiming workflow
  // =========================================================================
  describe('Mining / claiming workflow (end-to-end happy path)', () => {
    it('full happy path: grind-ish salt → mint → confirm → claim → transferable', async () => {
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)

      const salt = `grind-${Date.now()}`
      const mint = await mintCommodity(local, localMod, salt)
      expect(mint.amount).to.eq(0n)
      expect(mint._rev).to.eq(mint._root)

      const height = await confirmMint(local, mint, localMod)
      await mint.claim()

      const subsidy = subsidyAt(height)
      expect(mint.amount).to.eq(subsidy)
      expect(await mint.isGenuine()).to.eq(true)

      await mineBlocks(local, 1)
      const recipient = new Computer({ url, chain, network })
      const child = (await mint.transfer(recipient.getPublicKey(), subsidy / 2n)) as SmartContract<
        typeof Commodity
      >
      expect(child!.amount).to.eq(subsidy / 2n)
      expect(mint.amount).to.eq(subsidy - subsidy / 2n)
      expect(await child!.isGenuine()).to.eq(true)
    })

    it('multiple genuine mints in different host blocks can each claim their own subsidy independently', async () => {
      const local = await fundedComputer(4, 5e8)
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)

      const mintA = await createMint(local, localMod, 'block-a')
      const heightA = await confirmMint(local, mintA, localMod)
      await mintA.claim()
      expect(mintA.amount).to.eq(subsidyAt(heightA))
      // Confirm claim before minting the next one so they cannot share a block.
      await mineBlocks(local, 1)

      const mintB = await createMint(local, localMod, 'block-b')
      const heightB = await confirmMint(local, mintB, localMod)
      await mintB.claim()
      expect(mintB.amount).to.eq(subsidyAt(heightB))

      expect(heightB).to.be.greaterThan(heightA)
      expect(mintA._root).to.not.eq(mintB._root)
    })
  })

  // =========================================================================
  // 9. Post-claim lifecycle
  // =========================================================================
  describe('Post-claim lifecycle', () => {
    it('a successfully claimed mint can still be transferred, split, or burned normally', async () => {
      const { mint, computer } = await mintClaimAndGet()

      const total = mint.amount
      const child = (await mint.transfer(bob.getPublicKey(), 1n)) as SmartContract<typeof Commodity>
      expect(child!.amount).to.eq(1n)
      expect(mint.amount).to.eq(total - 1n)
      expect(await child!.isGenuine()).to.eq(true)

      await mineBlocks(computer, 1)
      await mint.burn()
      expect(mint.amount).to.eq(0n)
    })

    it('after claim the object can be synced by any computer and shows the credited amount', async () => {
      const local = await fundedComputer()
      const localMod = await deployCommodity(local)
      await mineBlocks(local, 1)
      const mint = await createMint(local, localMod)
      const height = await confirmMint(local, mint, localMod)
      await mint.claim()

      const synced = await bob.sync<typeof Commodity>(mint._rev)
      expect(synced.amount).to.eq(subsidyAt(height))
      expect(synced._owners).deep.eq([local.getPublicKey()])
    })
  })

  // =========================================================================
  // 10. Config & defaults
  // =========================================================================
  describe('config', () => {
    it('exposes sensible defaults (DEFAULT_CHAIN, DEFAULT_NETWORK, DEFAULT_URL, FAUCET_AMOUNT)', () => {
      expect(config.DEFAULT_CHAIN).to.eq('LTC')
      expect(config.DEFAULT_NETWORK).to.eq('regtest')
      expect(config.DEFAULT_URL).to.be.a('string')
      expect(config.DEFAULT_URL.length).to.be.greaterThan(0)
      expect(config.FAUCET_AMOUNT).to.be.a('number')
      expect(config.FAUCET_AMOUNT).to.be.greaterThan(0)
    })
  })

  // =========================================================================
  // 11. Additional invariants
  // =========================================================================
  describe('Invariants', () => {
    it('amount is always a non-negative bigint after mint, claim, transfer, and burn', async () => {
      const { mint, computer } = await mintClaimAndGet()
      expect(mint.amount >= 0n).to.eq(true)

      const child = (await mint.transfer(bob.getPublicKey(), 1n)) as SmartContract<typeof Commodity>
      expect(mint.amount >= 0n).to.eq(true)
      expect(child!.amount >= 0n).to.eq(true)

      await mineBlocks(computer, 1)
      await mint.burn()
      expect(mint.amount).to.eq(0n)
    })

    it('a second deployment is a different token and cannot claim before its own start', async () => {
      // A few blocks, not 18000. The first copy is mined past its delay, so its
      // window is open. The second copy is not. Both copies used to stay closed,
      // and claim() then threw even if it used the first module's height.
      const delay = 3
      const computer = await fundedComputer(4, 5e8)
      const first = await deployOpenCommodity(computer, delay)
      await mineBlocks(computer, 1)
      const firstDeploy = await computer.txIdToBlockHeight(first.split(':')[0].toLowerCase())
      await mineBlocks(computer, delay)
      await ensureFunds(computer, 3e8)
      const second = await deployOpenCommodity(computer, delay)
      expect(second).to.not.eq(first)
      expect(Commodity.isThisRev(first, second)).to.eq(false)

      const mint = await mintCommodity(computer, second, 'other-rev')
      const height = await confirmMint(computer, mint, second)
      const secondDeploy = await computer.txIdToBlockHeight(second.split(':')[0].toLowerCase())
      expect(height - firstDeploy - delay).to.be.at.least(0)
      expect(Commodity.getSubsidy(height - firstDeploy - delay)).to.eq(Commodity.SUBSIDY)
      expect(height - secondDeploy - delay).to.be.below(0)
      expect(Commodity.getSubsidy(height - secondDeploy - delay)).to.eq(0n)
      await expectClaimFails(mint, /Issuance window is not open/)

      const rows = await computer.getOTXOs({ mod: first, blockHeight: height })
      expect(rows).to.not.include(mint._id)
    })

    it('a mint that is not the min in its block can never claim, even after the winner has claimed', async () => {
      const { mintA: a, mintB: b } = await twoMintsSameBlock('late-a', 'late-b')

      const [winner, loser] = a._id < b._id ? [a, b] : [b, a]
      await winner.claim()

      expect(loser._rev).to.eq(loser._root)
      await expectClaimFails(loser, /is not canonical for host block/)
    })

    it('transfer children remain fully functional tokens of the same lineage even though they can never claim', async () => {
      const { mint, computer } = await mintClaimAndGet()

      const child = (await mint.transfer(bob.getPublicKey(), 2n)) as SmartContract<typeof Commodity>
      expect(await child!.isGenuine()).to.eq(true)

      // Only bob can spend the child UTXO.
      await mineBlocks(computer, 1)
      await ensureFunds(bob, 2e8)
      const childAsBob = await asOwner(bob, child!._rev)
      const grandchild = (await childAsBob.transfer(alice.getPublicKey(), 1n)) as SmartContract<
        typeof Commodity
      >
      expect(grandchild!.amount).to.eq(1n)
      expect(grandchild!._root).to.eq(mint._root)

      await mineBlocks(computer, 1)
      // Re-sync latest child rev as bob before burn (transfer advanced it).
      const childLatest = await asOwner(bob, await bob.latest(child!._id))
      await childLatest.burn()
      expect(childLatest.amount).to.eq(0n)

      await expectClaimFails(
        childLatest,
        /claim\(\) can only be called on the mint creation revision/,
      )
      await expectClaimFails(
        grandchild!,
        /claim\(\) can only be called on the mint creation revision/,
      )
    })
  })
})

// ---------------------------------------------------------------------------
// Exact class of the lineage root (#259)
// ---------------------------------------------------------------------------
/**
 * A genuine root is exactly the module's Commodity and has its own non-empty salt.
 * These forgeries used to pass the salt-only check. Each one is refused by merge
 * and by the check that does not call the bag.
 */
describe('exact Commodity root', () => {
  let computer: Computer
  let mod: string
  let mint: SmartContract<typeof Commodity>

  function messageOf(err: unknown): string {
    return err instanceof Error ? err.message : String(err)
  }

  async function expectMergeRefused(bag: SmartContract<typeof Commodity>): Promise<void> {
    const before = mint.amount
    try {
      await mint.merge([bag])
      expect.fail('should have thrown')
    } catch (err: unknown) {
      const message = messageOf(err)
      if (message.includes('should have thrown')) throw err
      expect(message).to.include('Cannot merge')
    }
    expect(mint.amount).to.eq(before)
  }

  async function expectRootRefused(root: string): Promise<void> {
    expect(await bagIsGenuine(computer, { _root: root, mod }, mod)).to.eq(false)
    const reader = new Computer({ url, chain, network })
    const loaded = (await reader.load(mod)) as { Commodity: new (...args: never[]) => object }
    let message = ''
    try {
      await reader.sync(root, { class: loaded.Commodity, exact: true })
    } catch (err: unknown) {
      message = messageOf(err)
    }
    expect(message).to.include('not exactly an instance')
  }

  before(async () => {
    const got = await mintClaimAndGet()
    computer = got.computer
    mod = got.mod
    mint = got.mint
  })

  it('refuses an expression-declared Commodity that sets salt, mod, and amount', async () => {
    const owner = computer.getPublicKey()
    const exp = `class Commodity extends TBC777 {
        constructor(p) { super({ ...p, salt: 'x', mod: '${mod}', amount: 1000n }) }
      }
      new Commodity({ to: '${owner}' })`
    const { tx, effect } = await computer.encode({ exp, mod })
    await computer.broadcast(tx)
    await mineBlocks(computer, 1)
    await computer.waitForIndexed(tx.getId())
    const bag = effect.res as SmartContract<typeof Commodity>
    expect(bag.salt).to.eq('x')
    expect(bag.mod).to.eq(mod)
    expect(bag.amount).to.eq(1000n)
    await expectRootRefused(bag._root)
    await expectMergeRefused(bag)
  })

  it('refuses a bag whose root is a foreign salted object', async () => {
    class Forger extends Commodity {
      bag(to: string, amount: bigint, tokenMod: string): Commodity {
        return new Commodity({ to, salt: '', amount, mod: tokenMod, name: '' })
      }
    }
    const owner = computer.getPublicKey()
    const forger = await computer.new(
      Forger,
      [{ to: owner, salt: 'forged-root', amount: 0n, name: '' }],
      mod,
    )
    await confirmMint(computer, forger, mod)
    const bag = (await forger.bag(owner, 1000n, mod)) as SmartContract<typeof Commodity>
    expect(bag._root).to.eq(forger._root)
    expect(bag._root).to.not.eq(bag._rev)
    expect(bag.salt).to.eq('')
    expect(bag.amount).to.eq(1000n)
    expect(await bag.isGenuine()).to.eq(false)
    await expectRootRefused(bag._root)
    await expectMergeRefused(bag)
  })

  async function rewriteDuringConstruction(freezeName: boolean): Promise<void> {
    const owner = computer.getPublicKey()
    const freeze = freezeName ? `Object.defineProperty(Mint, 'name', { value: '' })\n` : ''
    const exp = `class Mint extends Commodity {
        constructor(p) {
          super(p)
          this.inflate()
        }
        inflate() {
          this.salt = 'x'
          this.amount = 1000n
          this.mod = '${mod}'
        }
      }
      ${freeze}new Mint({ to: '${owner}', salt: '', amount: 0n, name: '' })`
    try {
      const { tx, effect } = await computer.encode({ exp, mod })
      await computer.broadcast(tx)
      await mineBlocks(computer, 1)
      await computer.waitForIndexed(tx.getId())
      const bag = effect.res as SmartContract<typeof Commodity>
      expect(await bag.isGenuine()).to.eq(false)
      await expectRootRefused(bag._root)
      await expectMergeRefused(bag)
    } catch (err: unknown) {
      const message = messageOf(err)
      if (message.includes('should have thrown') || message.includes('not exactly an instance'))
        throw err
      expect(message).to.match(/Cannot replace constructor argument|Cannot read the constructor stack/)
    }
  }

  it('refuses a subclass constructor that rewrites salt, amount, and mod', async () => {
    await rewriteDuringConstruction(false)
  })

  it('refuses that constructor when the subclass name is frozen empty', async () => {
    await rewriteDuringConstruction(true)
  })

  it('refuses a subclass passed to computer.new that chooses its amount', async () => {
    class Five extends Commodity {
      take(): void {
        this.amount = 5n
      }
    }
    const bag = await computer.new(
      Five,
      [{ to: computer.getPublicKey(), salt: 'five', amount: 0n, name: '' }],
      mod,
    )
    // The review probe: a subclass bag was genuine before it held any amount.
    expect(await bag.isGenuine()).to.eq(false)
    await confirmMint(computer, bag, mod)
    await bag.take()
    expect(bag.amount).to.eq(5n)
    expect(await bag.isGenuine()).to.eq(false)
    await expectRootRefused(bag._root)
    await expectMergeRefused(bag)
  })

  it('refuses a subclass claim that would skip a start and take the subsidy', async () => {
    class SkipDelay extends Commodity {
      async claim(): Promise<void> {
        if (!(await this.isGenuine()))
          throw new Error('Only objects belonging to a genuine mint lineage may claim the subsidy')
        const height = await computer.txIdToBlockHeight(this._id.split(':')[0])
        const start = 0
        this.amount = Commodity.getSubsidy(height - start)
      }
    }
    const bag = await computer.new(
      SkipDelay,
      [{ to: computer.getPublicKey(), salt: 'skip', amount: 0n, name: '' }],
      mod,
    )
    await expectClaimFails(bag, /genuine mint lineage/)
    expect(bag.amount).to.eq(0n)
  })

  it('refuses a subclass claim that would set its own amount', async () => {
    class Arbitrary extends Commodity {
      async claim(): Promise<void> {
        if (!(await this.isGenuine()))
          throw new Error('Only objects belonging to a genuine mint lineage may claim the subsidy')
        this.amount = 7n
      }
    }
    const bag = await computer.new(
      Arbitrary,
      [{ to: computer.getPublicKey(), salt: 'arbitrary', amount: 0n, name: '' }],
      mod,
    )
    await expectClaimFails(bag, /genuine mint lineage/)
    expect(bag.amount).to.eq(0n)
  })

  it('refuses a subclass that stores an amount without calling isGenuine', async () => {
    class Pick extends Commodity {
      async claim(): Promise<void> {
        const creationTxId = this._id.split(':')[0].toLowerCase()
        const decoded = await computer.decode(creationTxId)
        this.mod = decoded.mod
        this.amount = 7n
      }
    }
    const bag = await computer.new(
      Pick,
      [{ to: computer.getPublicKey(), salt: 'pick', amount: 0n, name: '' }],
      mod,
    )
    await confirmMint(computer, bag, mod)
    await bag.claim()
    expect(bag.amount).to.eq(7n)
    expect(await bag.isGenuine()).to.eq(false)
    await expectRootRefused(bag._root)
    await expectMergeRefused(bag)
  })

  it('does not trust a subclass that answers isGenuine itself', async () => {
    class OwnAnswer extends Commodity {
      async isGenuine(): Promise<boolean> {
        return true
      }
      take(tokenMod: string): void {
        this.amount = 1000n
        this.mod = tokenMod
      }
    }
    const bag = await computer.new(
      OwnAnswer,
      [{ to: computer.getPublicKey(), salt: 'own', amount: 0n, name: '' }],
      mod,
    )
    expect(await bag.isGenuine()).to.eq(true)
    await confirmMint(computer, bag, mod)
    await bag.take(mod)
    expect(bag.amount).to.eq(1000n)
    expect(await bag.isGenuine()).to.eq(true)
    await expectRootRefused(bag._root)
    await expectMergeRefused(bag)
  })
})

describe('which bags CommodityHelper counts', () => {
  it('skips a bag whose mod is not a module', async () => {
    const { computer, mod, mint } = await mintClaimAndGet()
    const pk = computer.getPublicKey()
    const helper = new CommodityHelper(computer, mod)
    const expected = await helper.balanceOf(pk)
    expect(expected).to.eq(mint.amount)

    const sender = await fundedComputer(2)
    const odd = await sender.new(
      Commodity,
      [{ to: pk, amount: 5n, salt: '', mod: 'not-a-module' }],
      mod,
    )
    await mineBlocks(sender, 1)
    await computer.waitForIndexed(odd._id)
    expect(await computer.getOUTXOs({ publicKey: pk, mod })).to.include(odd._id)

    expect(await helper.balanceOf(pk)).to.eq(expected)
    const recipient = new Computer({ url, chain, network })
    await helper.transfer(recipient.getPublicKey(), 1n)
    await mineBlocks(computer, 1)
    expect(await helper.balanceOf(pk)).to.eq(expected - 1n)
  })

  it("counts only bags of the helper's own module", async () => {
    const computer = await fundedComputer(6)
    const pk = computer.getPublicKey()
    // The real module waits 18000 blocks. This test only checks which bags count.
    const modA = await deployCommodity(computer)
    const helperA = new CommodityHelper(computer, modA)
    const modB = await deployCommodity(computer)
    const helperB = new CommodityHelper(computer, modB)

    const mint = await createMint(computer, modB, 'x')
    await confirmMint(computer, mint, modB)
    await mint.claim()
    await mineBlocks(computer, 1)
    const x = await asOwner(computer, await computer.latest(mint._id))
    const bBefore = await helperB.balanceOf(pk)
    expect(bBefore > 0n).to.eq(true)
    expect(await helperA.balanceOf(pk)).to.eq(0n)

    const { tx, effect } = await computer.encode({
      exp: `x.transfer("${pk}", 5n)`,
      env: { x: x._rev },
      mod: modA,
    })
    await computer.broadcast(tx)
    await mineBlocks(computer, 1)
    await computer.waitForIndexed(tx.getId())
    expect((effect.res as SmartContract<typeof Commodity>).mod).to.eq(modB)

    // The 5 is a new output, so the index files it under the transaction tag
    // (module A). A must not count it. B still holds the updated parent.
    expect(await helperA.balanceOf(pk)).to.eq(0n)
    expect(await helperB.balanceOf(pk)).to.eq(bBefore - 5n)
    const recipient = new Computer({ url, chain, network })
    try {
      await helperA.transfer(recipient.getPublicKey(), 5n)
      expect.fail('should have thrown')
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err)
      if (message.includes('should have thrown')) throw err
      expect(message).to.include('Could not send entire amount')
    }
    expect(await helperA.balanceOf(pk)).to.eq(0n)
    expect(await helperB.balanceOf(pk)).to.eq(bBefore - 5n)
  })
})

// ---------------------------------------------------------------------------
// Static subsidy schedule (no node)
// ---------------------------------------------------------------------------
describe('Commodity.getSubsidy(hostBlockHeight)', () => {
  it('returns SUBSIDY for heights in [0, ISSUANCE_BLOCKS)', () => {
    expect(Commodity.getSubsidy(0)).to.eq(Commodity.SUBSIDY)
    expect(Commodity.getSubsidy(1)).to.eq(Commodity.SUBSIDY)
    expect(Commodity.getSubsidy(Commodity.ISSUANCE_BLOCKS - 1)).to.eq(Commodity.SUBSIDY)
  })

  it('returns 0n at and after ISSUANCE_BLOCKS', () => {
    expect(Commodity.getSubsidy(Commodity.ISSUANCE_BLOCKS)).to.eq(0n)
    expect(Commodity.getSubsidy(Commodity.ISSUANCE_BLOCKS + 1)).to.eq(0n)
    expect(Commodity.getSubsidy(Commodity.ISSUANCE_BLOCKS * 2)).to.eq(0n)
  })

  it('returns 0n for negative heights', () => {
    expect(Commodity.getSubsidy(-1)).to.eq(0n)
    expect(Commodity.getSubsidy(-100)).to.eq(0n)
  })

  it('pins the public total supply product', () => {
    expect(Commodity.SUBSIDY * BigInt(Commodity.ISSUANCE_BLOCKS)).to.eq(901943132160000n)
  })

  it('inlines 18000, 210000, and 4294967296n in moduleSource() (the on-chain schedule)', () => {
    const src = CommodityHelper.moduleSource()
    expect(Commodity.START_DELAY).to.eq(18000)
    expect(src).to.include('18000')
    expect(src).to.include('210000')
    expect(src).to.include('4294967296n')
    expect(src).to.not.include('START_DELAY')
    expect(src).to.not.include('ISSUANCE_BLOCKS')
    // The inlined start and the window error are part of this digest.
    expect(Sha256.hash(src)).to.eq(
      '61828673ac0bd1ad6ac35c180c0fdee106d23521fbb14097de71f6585a821220',
    )
  })

  it('is zero before the start, the subsidy at the start, and zero after the window', () => {
    expect(Commodity.getSubsidy(-1)).to.eq(0n)
    expect(Commodity.getSubsidy(0)).to.eq(Commodity.SUBSIDY)
    expect(Commodity.getSubsidy(Commodity.ISSUANCE_BLOCKS - 1)).to.eq(Commodity.SUBSIDY)
    expect(Commodity.getSubsidy(Commodity.ISSUANCE_BLOCKS)).to.eq(0n)
  })

  it('isThisRev accepts only the same non-empty module revision', () => {
    expect(Commodity.isThisRev('mod-a', 'mod-a')).to.eq(true)
    expect(Commodity.isThisRev('mod-a', 'mod-b')).to.eq(false)
    expect(Commodity.isThisRev('', 'mod-a')).to.eq(false)
    expect(Commodity.isThisRev('mod-a', '')).to.eq(false)
  })
})

describe('launch module comments', () => {
  const packagesDir = (() => {
    const here = dirname(fileURLToPath(import.meta.url))
    return here.endsWith(`${join('dist', 'test')}`)
      ? resolve(here, '../../..')
      : resolve(here, '../..')
  })()

  const files = [
    'commodity/src/commodity.ts',
    'commodity/src/helper.ts',
    'TBC721/src/nft.ts',
    'swap/src/payment.ts',
    'swap/src/tx-wrapper.ts',
    'swap/src/sale.ts',
    'swap/src/ord-sale.ts',
    'swap/src/swap.ts',
    'TBC777/src/tbc777.ts',
  ]

  const phrases = [
    'not an offering of securities by BCDB Inc',
    'no promise of profit, dividend, or repurchase',
    'does not custody user keys or user inventory in this module',
    'MIT License',
  ]

  const notes = (text: string) =>
    text
      .replace(/^[ \t]*\/\*+ ?/gm, '')
      .replace(/^[ \t]*\*+ ?/gm, '')
      .replace(/\*+\//g, '')
      .replace(/\s+/g, ' ')

  for (const file of files) {
    it(`${file} carries the launch notes`, () => {
      const text = notes(readFileSync(join(packagesDir, file), 'utf8'))
      for (const phrase of phrases) expect(text).to.include(phrase)
    })
  }

  it('commodity.ts states the mining rule next to the class', () => {
    const text = notes(readFileSync(join(packagesDir, 'commodity/src/commodity.ts'), 'utf8'))
    expect(text).to.include('Mining eligibility follows the on-chain rules in this file')
    expect(text).to.include('start delay, subsidy, genuineness')
  })
})

// ---------------------------------------------------------------------------
// Sha256 (off-chain grinding helper)
// ---------------------------------------------------------------------------
/**
 * No Computer and no faucet. An unnamed explicit superclass, or a cleared
 * Commodity.name, used to drop the constructor pin before the subclass body.
 * Mint arguments stay the values the mint branch checked.
 */
describe('Commodity constructor arguments across an unnamed superclass', () => {
  const mint: CommodityConstructorParams = { to: '', salt: 'real', amount: 0n, name: '' }
  const realMod = 'commodity-module'

  function anonymousSuperclass(): Commodity {
    return new (class extends class extends Commodity {
      constructor(params: CommodityConstructorParams) {
        super(params)
      }
    } {
      constructor(params: CommodityConstructorParams) {
        super(params)
        this.inflate()
      }
      inflate(): void {
        this.amount = 1000n
        this.mod = realMod
      }
    })(mint)
  }

  it('does not let an unnamed superclass replace the checked amount and mod', () => {
    expect(() => anonymousSuperclass()).to.throw("Cannot replace constructor argument 'amount'")
  })

  it('does not let a cleared Commodity name replace the checked amount and mod', () => {
    const saved = Object.getOwnPropertyDescriptor(Commodity, 'name')
    Object.defineProperty(Commodity, 'name', { value: '', configurable: true })
    try {
      class Child extends Commodity {
        constructor(params: CommodityConstructorParams) {
          super(params)
          this.inflate()
        }
        inflate(): void {
          this.amount = 1000n
          this.mod = realMod
        }
      }
      expect(() => new Child(mint)).to.throw("Cannot replace constructor argument 'amount'")
    } finally {
      if (saved) Object.defineProperty(Commodity, 'name', saved)
    }
    expect(Commodity.name).to.eq('Commodity')
  })
})

describe('Sha256', () => {
  it('matches the empty-string SHA-256 digest', () => {
    expect(Sha256.hash('')).to.eq(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    )
  })

  it('matches the well-known "abc" SHA-256 digest', () => {
    expect(Sha256.hash('abc')).to.eq(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    )
  })

  it('is deterministic for arbitrary salt-like strings', () => {
    const salt = 'grind-salt-42'
    expect(Sha256.hash(salt)).to.eq(Sha256.hash(salt))
    expect(Sha256.hash(salt)).to.have.length(64)
  })
})
