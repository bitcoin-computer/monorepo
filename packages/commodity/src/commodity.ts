/**
 * Digital commodity on Bitcoin Computer.
 *
 * This module is software people may run. It is not an offering of securities
 * by BCDB Inc. There is no promise of profit, dividend, or repurchase. BCDB
 * Inc. does not custody user keys or user inventory in this module. Mining
 * eligibility follows the on-chain rules in this file (start delay, subsidy,
 * genuineness). MIT License.
 *
 * One module revision is one token. At most one subsidy is issued per host
 * block, to the genuine mint whose creation revision is the lexicographically
 * smallest new object of this revision in that block. The subsidy window is
 * counted from the module start, which is 18000 blocks after deployment.
 * Only a mint still at its creation revision can claim. A transfer cannot.
 * A genuine mint is exactly this module's Commodity and has its own non-empty salt.
 */

import type { TBC20 } from '@bitcoin-computer/TBC20'
import { TBC777, TBC777Params } from '@bitcoin-computer/TBC777'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Constructor<T> = new (...args: any[]) => T

/**
 * Constructor arguments accepted by Commodity.
 *
 * Aligns with TBC777 / TBC20 (single params object). Typical call sites:
 * - Mint: `new Commodity({ to, salt, amount: 0n })`
 * - Transfer child: `new Commodity({ to, amount, salt: '', mod })`
 *
 * `amount` and `name` are optional at the call site (default `0n` / `''`).
 * `mod` is stamped by `claim()` on genuine mints and copied onto split children.
 * Other fields match TBC777Params (including optional `symbol`, `remoteRoot`, …).
 */
export type CommodityConstructorParams = {
  to: string
  /** Token amount. Default `0n` (must be `0n` for genuine mints). */
  amount?: bigint
  /** Optional display name. Default `''`. */
  name?: string
  /** Free-form grinding salt; non-empty marks a genuine mint root. Default `''`. */
  salt?: string
  /** Module specifier. Set by `claim()`; copied onto transfer children. */
  mod?: string
  symbol?: string
  remoteRoot?: TBC777Params['remoteRoot']
  withdrawn?: TBC777Params['withdrawn']
  finalWithdrawn?: TBC777Params['finalWithdrawn']
  escrow?: TBC777Params['escrow']
  [s: string]: unknown
}

/**
 * Chain-specific configuration defaults.
 */
export const config = {
  DEFAULT_CHAIN: 'LTC',
  DEFAULT_NETWORK: 'regtest',
  DEFAULT_URL: 'http://localhost:1031',
  FAUCET_AMOUNT: Number(process.env.FAUCET_AMOUNT) || 100000000,
}

/**
 * One module revision is one token. claim() credits the block subsidy when
 * this mint is the smallest new object of this revision in its host block.
 * Heights are counted from the module start. Mining eligibility follows the
 * on-chain rules in this file.
 *
 * A genuine root is exactly this module's Commodity and has its own non-empty
 * salt. A child inherits `_root`. `mod` is stamped by `claim()` and exposed as
 * `root`. Extends TBC777. A deployed module exports TBC20, EscrowAuditor,
 * TBC777, and Commodity.
 */
export class Commodity extends TBC777 {
  amount!: bigint

  /**
   * Free-form grinding salt. Miners vary this string (or any free field) until
   * the resulting mint obtains a competitively small creation revision. Stored
   * for transparency; never cryptographically checked.
   *
   * A genuine mint root is exactly this module's Commodity and was created with
   * a non-empty salt. Transfers and splits deliberately pass the empty string
   * so that only original mint roots authenticate a lineage.
   */
  salt!: string

  /**
   * Module specifier of this Commodity. Empty until a successful `claim()`.
   * Split children copy it from the parent. `get root()` returns this.
   */
  mod!: string

  /**
   * Off-chain convenience: blocks from deployment to the first subsidy block.
   * Must match the inlined `18000` in `claim`. Does not ship via `Class.toString()`.
   */
  static START_DELAY = 18000

  /**
   * True when `tokenRev` is this module revision. Empty is not a revision.
   * One module revision is one token type.
   */
  static isThisRev(moduleRev: string, tokenRev: string): boolean {
    return typeof moduleRev === 'string' && moduleRev !== '' && moduleRev === tokenRev
  }

  /**
   * Off-chain convenience: host blocks in the issuance window. Must match the
   * inlined cutoff in `getSubsidy`. Does not ship via `Class.toString()`.
   */
  static ISSUANCE_BLOCKS = 210000

  /**
   * Off-chain convenience: units credited per host block in the window.
   * `2^32 = 4294967296`. Must match the inlined return in `getSubsidy`.
   * Does not ship via `Class.toString()`.
   */
  static SUBSIDY = 4294967296n

  /**
   * A mint uses amount 0n. Mining eligibility follows the on-chain rules in this file.
   *
   * Two construction paths (via a single params object, same shape as TBC777):
   *
   * 1. Mining / minting (salt non-empty):
   *    - amount must be 0n
   *    - creates a new mint root (amount = 0n)
   *    - `mod` is forced to `''`; `claim()` stamps it from the creation tx
   *    - this object is the only kind eligible to claim a subsidy
   *
   * 2. Transfer / split (salt === ''):
   *    - amount taken from the parent
   *    - child inherits the parent's `_root` (framework guarantee)
   *    - `mod` is copied from the parent so the child stays the same token
   *    - permanently ineligible to claim (its `_rev` never equals its `_root`)
   *
   * Transfer factories call `new Ctor({ to, amount, salt: '', mod, ... })`.
   */
  constructor(params: CommodityConstructorParams) {
    const { to, salt = '', amount = 0n, name = '', mod: modParam = '', ...rest } = params

    if (salt) {
      if (amount !== 0n) throw new Error('Mined Commodity must start with amount === 0n')
      // Ignore caller-supplied mod; claim() is the only writer for mints.
      super({ to, amount, salt, name, ...rest, mod: '' })
    } else {
      if (amount < 0n) throw new Error('Amount cannot be negative')
      super({ to, amount, salt, name, ...rest, mod: modParam })
    }
  }

  /**
   * Fungibility identifier: the module specifier, or `''` before claim.
   * All claimed genuine mints of the same module share this `root`.
   */
  get root(): string {
    return this.mod
  }

  /**
   * True when `rev` was built by exactly this module's Commodity and that
   * object's own salt is non-empty. A subclass does not count.
   *
   * Any root in hand takes the no-sync path, including a claimed mint, which
   * is always confirmed. Its prototype is this load's Commodity exactly when
   * the exact check would pass. Any other root is read with
   * `computer.sync(..., { exact: true })`.
   */
  private async lineageOk(rev: string, inHand?: object): Promise<boolean> {
    let root: object
    if (inHand !== undefined && (inHand as { _rev?: string })._rev === rev) {
      if (Reflect.getPrototypeOf(inHand) !== Commodity.prototype) return false
      root = inHand
    } else {
      try {
        root = (await computer.sync(rev, { class: Commodity, exact: true })) as object
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        if (message.includes('not exactly an instance') || message.includes('not an instance of'))
          return false
        throw err
      }
    }
    const desc = Object.getOwnPropertyDescriptor(root, 'salt')
    return !!desc && 'value' in desc && !!desc.value
  }

  /**
   * Returns true iff this object descends from a genuine mint. The immutable
   * `_root` is exactly this module's Commodity and carries a non-empty own salt.
   * Every child inherits its parent's `_root`, so this one check authenticates
   * the lineage. Syncs only that short root.
   */
  async isGenuine(): Promise<boolean> {
    return this.lineageOk(this._root, this._root === this._rev ? this : undefined)
  }

  /**
   * Split factory used by transfer(). Always builds a non-mint child (salt '')
   * and copies `mod` so the child stays the same fungible token. Drops
   * escrow bookkeeping so recipients do not inherit claim history.
   */
  protected _createTransferToken(to: string, amount: bigint): this {
    // Debit before creating: see TBC20._createTransferToken. This method is reachable directly
    // from a transaction, so the balance check cannot live only in `transfer`.
    if (amount <= 0n) throw new Error('Transfer amount must be positive')
    if (this.amount < amount) throw new Error('Insufficient funds')
    this.amount -= amount

    const Ctor = this.constructor as Constructor<this>
    return new Ctor({
      to,
      amount,
      salt: '',
      mod: this.mod,
      name: this.name ?? '',
      symbol: this.symbol ?? '',
    })
  }

  /**
   * Same module (non-empty `mod`, stamped by claim) and both roots exactly
   * this module's Commodity, each with its own non-empty salt. Reads the
   * salt descriptor, so a getter cannot supply it. Does not call the other bag.
   */
  protected async isFungibleWith(other: TBC20): Promise<boolean> {
    const o = other as Commodity
    if (!Commodity.isThisRev(this.mod, o.mod)) return false
    if (!(await this.lineageOk(this._root, this._root === this._rev ? this : undefined)))
      return false
    return this.lineageOk(o._root, o._root === o._rev ? o : undefined)
  }

  async isEqualTo(other: TBC777): Promise<boolean> {
    return this.isFungibleWith(other)
  }

  /**
   * Claim the block subsidy if and only if this smart object is a genuine mint
   * whose creation revision is the canonical (lexicographically smallest)
   * creation revision of this module revision in its host block. Mining
   * eligibility follows the on-chain rules in this file.
   *
   * Eligibility: may be called successfully only while the object is still at
   * its mint creation revision (_rev === _root). After any mutation the
   * creation revision is spent and can never claim. Transfer and split children
   * are permanently ineligible.
   *
   * Algorithm (all steps are deterministic InnerComputer operations that never
   * sync candidate objects):
   *
   * 1. Assert we are still on the mint creation revision (_rev === _root).
   * 2. Recover the creation txid of this object from its _id.
   * 3. Look up the host-chain block height of that txid.
   * 4. Decode the creation transaction to obtain the module identifier.
   * 5. Ask for one row: the lexicographically smallest new object revision of
   *    that module in the block.
   *    getOTXOs({ mod, blockHeight, previous: 'NULL', order: 'ASC', limit: 1 }).
   *    previous: 'NULL' selects outputs with no parent revision (mints and
   *    split children). A transfer is an update and is excluded. Spent
   *    creations stay in the index, so a validator that re-evaluates claim()
   *    after the winner is spent still sees the same row.
   * 6. That revision is the winner.
   * 7. If it equals this object’s _id, credit getSubsidy(blockHeight - start).
   *    start is the deployment height plus 18000. Subsidy 0n throws.
   * 8. Confirm the root is exactly this module's Commodity and its own salt is
   *    non-empty (only the short root is synced).
   *
   * Because getOTXOs / decode / txIdToBlockHeight are pure functions of the
   * immutable host-chain state, every honest validator reaches the identical
   * conclusion. No deep histories are ever replayed.
   *
   * Important: use getOTXOs (all object TXOs), not getOUTXOs (unspent only).
   * claim() spends the creation UTXO; if selection used getOUTXOs, replaying
   * claim during sync would see an empty candidate set, and a same-block loser
   * could claim after the winner spent their creation.
   *
   * A split child has no parent revision, so it still competes. If that child
   * is the smallest such revision, no mint can claim and the subsidy for that
   * host block is permanently lost. In practice this is negligible: there is
   * no economic incentive to grind a non-mint (it can never claim), and once
   * the token has any utility modest grinding by real minters reliably produces
   * the absolute minimum. Host miners also have a strong interest in including
   * a genuine winning mint.
   *
   * Host miners choose which mint creations a block includes. Ordinary
   * transfers have no MEV surface with respect to the subsidy.
   */
  async claim() {
    // Must be called on the mint creation revision itself (_rev === _root).
    // After any mutation the creation revision is spent and can no longer
    // claim. Transfer/split children are permanently ineligible.
    if (this._rev !== this._root)
      throw new Error('claim() can only be called on the mint creation revision of an object')

    // Extract txid robustly (never assumes fixed-length hex prefix).
    const creationTxId = this._id.split(':')[0].toLowerCase()
    const blockHeight = await computer.txIdToBlockHeight(creationTxId)
    const { mod } = await computer.decode(creationTxId)
    if (!mod) throw new Error('Could not recover module from creation tx')

    // One index row: the lexicographically smallest new object of this module
    // in the host block (spent or unspent). Pure index query – no objects
    // materialised. Must be getOTXOs, not getOUTXOs: after a successful claim
    // the creation is spent, and validators re-evaluate claim() when syncing
    // the claimed rev. previous: 'NULL' keeps mints and split children and
    // drops transfers and later claims, which have a parent revision.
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

    // The root must be exactly this module's Commodity, with its own non-empty
    // salt. A subclass, or an empty salt, cannot claim even if it holds the
    // min revision. Only the short root is synced.
    if (!(await this.isGenuine()))
      throw new Error('Only objects belonging to a genuine mint lineage may claim the subsidy')

    const deployHeight = await computer.txIdToBlockHeight(mod.split(':')[0].toLowerCase())
    // One start height: deployment block plus 18000. Inlined so the delay ships.
    const start = deployHeight + 18000
    this.mod = mod
    const subsidy = Commodity.getSubsidy(blockHeight - start)
    if (subsidy === 0n) throw new Error('Issuance window is not open')
    this.amount = subsidy
  }

  /**
   * Subsidy for a height counted from the module start. Pass
   * `blockHeight - start`, where start is the deployment height plus 18000.
   * The first 210000 blocks from that start pay 4294967296n. Every other
   * height, including before the start, pays 0n. Mining eligibility follows
   * the on-chain rules in this file.
   *
   * Literals are inlined (no numeric separators, no static-field reads) so
   * `Class.toString()` / `CommodityHelper.moduleSource()` is the on-chain
   * schedule. Statics exist for UI and tests and must match these literals.
   */
  static getSubsidy(heightFromStart: number): bigint {
    // Inlined, no numeric separators: Class.toString() / moduleSource() grep.
    // Do not read Commodity.ISSUANCE_BLOCKS / SUBSIDY / START_DELAY from here.
    if (heightFromStart < 0) return 0n
    if (heightFromStart >= 210000) return 0n
    return 4294967296n
  }
}
