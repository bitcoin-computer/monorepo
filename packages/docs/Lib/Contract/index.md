---
icon: log
---

# Contract

The `Contract` class allows you to create objects whose properties can only be updated through its methods. This enables the development of smart contracts in JavaScript. For details, please see [here](../../language.md).

If a class `C` extends from `Contract` and if `c` is an instance of `C` then an error is thrown if

- a property of `c` is created, updated or deleted outside of a method of `c`
- a property `_id`, `_rev` or `_root` of `c` is created, updated, or deleted.

In order to provide the two guarantees above we also need to forbid assigning to `this` inside of constructors. Instead, an object can be passed into `super` to initialize an object.

## Examples

### Updating Properties Outside of Methods

```js
class C extends Contract {
  constructor() {
    super({ n: 0 })
  }

  set(n: number) {
    this.n = n
  }
}

const c = new C()

// Assigning n through a method works
c.set(1)

expect(() => {
  // Assigning to property outside of a method throws an error
  c.n = 2
}).to.throw("Cannot set property 'n' directly")
```

### Updating `_id`, `_rev` or `_root`

```js
class C extends Contract {
  set(rev) {
    this._rev = rev
  }
}

const c = new C()

expect(() => {
  // Assigning a provenance property throws an error, even inside a method
  c.set('rev')
}).to.throw('Cannot set _rev')
```

### Using the Initialization Object

```js
class C extends Contract {
  n: number

  constructor() {
    // Use the initialization object
    super({ n: 0 })
  }
}

const c = new C()
expect(c.n).eq(0)
```

## Objects inside Objects

An on-chain object can hold other on-chain objects. Call their methods the same way:

```js
const box = await computer.new(Box, [1])
const pair = await computer.new(Pair, [box])

await pair.first.add(100) // broadcasts one transaction
pair.first.v // 101
```

The rule is the same everywhere: **a method call on an on-chain object broadcasts a transaction**.

An object and the objects that hold it change together:

- When an object changes, or is passed to a call that sends a transaction, the objects that hold it get a new revision too.
- When an object takes or lets go of another one, both get a new revision.

So the caller must own all of them. If two users own them, both sign the transaction.

Another variable for the same object, like `box`, keeps the state it had. Load the latest state before you use it: `await computer.sync(await computer.latest(box._id))`.

Always `await` a method call on an on-chain object, also when the method only reads. It returns a promise. TypeScript knows the class of an inner object, so a missing `await` is an error there.

## Querying inside of a Contract

Smart contracts can access a restricted global `computer` (the **InnerComputer**) to read on-chain history and block metadata. These helpers do not write blockchain state. They exist so contracts can traverse revision graphs, load modules, or base decisions on confirmed chain data in a **deterministic** way.

Architecture (SES sandbox, eval-frame invalidation, hardened endowment, client vs contract `computer`) is documented in **[Sandbox & Inner Computer](./sandbox-and-inner-computer.md)**. Reads of another built-in chain are documented in **[Cross-chain reads](./cross-chain.md)**.

The outer [`Computer`](../Computer/index.md) client API is **not** the same surface: many client methods may return `undefined` for mempool data or live tips. Inside a contract, almost every “not yet known / not yet confirmed” observation **invalidates** the whole evaluation so two validators can never disagree under chain extension.

### Determinism property (observation stability)

Let `b₁` and `b₂` be chain states such that `b₂` extends `b₁` (every block and transaction present in `b₁` is also in `b₂`).

For any InnerComputer method `m` and arguments `args`:

> If `computer.m(...args)` **succeeds without invalidation** against `b₁`, then the same call against `b₂` must succeed and return the **same value**.

Successful observations must therefore be **invariant under future chain growth**. Transient facts (mempool-only txs, “no next revision yet”, unspent tip as “last”, future block heights) must not become part of a valid transition.

### How invalidation works

1. On a forbidden observation, InnerComputer marks the **current evaluation frame** invalid and throws. There is **no per-instance invalid flag**. Each `Db.eval` / `Modules.load` binds a frame via `withEvalInvalidation`:
   - **Node:** `AsyncLocalStorage` (loaded without a static `node:async_hooks` import so browser bundles stay clean). Concurrent evals are isolated by async context.
   - **Browser:** await-scoped stack with serialized roots (no Promise patching under SES `lockdown`). Nested loads still nest; concurrent root evals queue.
2. The host installs the active observation client on the frame; free-var query methods route to that client for the evaluation. Invalidation always writes the **active frame**, so catch-and-continue cannot soft-succeed.
3. A contract `try/catch` **cannot** clear invalidation — the endowment has no invalidation API. After the compartment returns **or** throws, the host rejects using **only** the frame it holds (`frame.invalid` / `frame.msg`).
4. The compartment is endowed with a **hardened query-only facade** of InnerComputer methods (no internal `Computer` client, no `isInvalid` / `resetInvalid`, methods not replaceable).
5. **`console` is only available in `dev` / `debug` mode.** In **`prod`**, contracts must not use `console` (it is not in scope → `ReferenceError`). Logging is not part of the deterministic on-chain API; see [Sandbox & Inner Computer](./sandbox-and-inner-computer.md#console-endowment-dev-only).

#### Error message shape

All invalidation errors exposed to callers end with **exactly one** copy of:

> Accessing non-existent on-chain state inside a smart contract is forbidden.

- Policy rejections (for example, future `getBlockHash` height, missing `getTXOs` stabilizer) and missing/unconfirmed observations both go through a shared formatter as soon as invalidation fires. A short reason may appear **before** the standard suffix; the suffix is never doubled.
- Uncaught throws and catch-and-continue paths share this shape: the thrown error and `frame.msg` already carry the single suffix; `Db.eval` rethrows the same canonical form when the frame is invalid.

Clients and tests should match with `message.endsWith(...)` (or equivalent). Do not expect a short policy reason alone without the forbidden suffix.

### Confirmed locations only

Most location-based APIs require the referenced **transaction to be confirmed** (in a block) before the call may succeed. Unconfirmed / mempool locations are treated as transient.

| API                                                   | Confirmation rule                                                                                                                 |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `sync`, `decode`, `getAncestors`, `getRawTransaction` | Starting location / txId must be confirmed                                                                                        |
| `load`                                                | Module deploy location (`txId:vout`) must be confirmed                                                                            |
| `first`, `prev`                                       | Starting revision’s tx must be confirmed                                                                                          |
| `next`                                                | Starting revision **and** returned successor must be confirmed                                                                    |
| `last`                                                | Starting revision, returned tip, and the tip’s **spending** tx must be confirmed (unspent tip or mempool-only spend → invalidate) |
| `txIdToBlockTime`                                     | Tx must be confirmed (no nullish “not mined yet”)                                                                                 |
| `txIdToBlockHeight` / `txIdToBlockHash`               | Unconfirmed → invalidate (no block hash / not mined yet)                                                                          |
| `getTXOs`, `getOTXOs`                                | Must include a **stabilizing filter** (below); future/negative heights forbidden                                                  |

**App / test implication:** after `deploy`, `new`, method calls, or `delete`, wait for confirmation before on-chain code that walks history, loads modules, or calls `last` / `next` / `txIdToBlockTime` on those locations.

### Full API reference (InnerComputer)

| Function                         | Signature                         | Returns                    | Invalidates when                                                                                                               |
| -------------------------------- | --------------------------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `sync`                           | `sync(location)` or `sync(location, { chain })` | Object state (deep-cloned) | Missing / unconfirmed location. With `{ chain }`: second argument not a plain object, unknown key, third argument, chain not a string, not built in, or not configured; location not a txid or revision |
| `decode`                         | `decode(txId, { chain }?)`            | `{ exp, env?, mod? }`      | Missing / unconfirmed tx. Same chain-argument failures as `sync`                                                               |
| `load`                           | `load(location, { chain }?)`          | Module exports             | Missing / unconfirmed module location. Same chain-argument failures as `sync`                                                  |
| `getAncestors`                   | `getAncestors(location, { chain }?)`  | `string[]` (may be empty)  | Missing / unconfirmed start; empty array is **valid**. Same chain-argument failures as `sync`                                  |
| `first`                          | `first(rev, { chain }?)`              | Creation rev (`string`)    | Missing / unconfirmed start. Same chain-argument failures as `sync`                                                            |
| `prev`                           | `prev(rev, { chain }?)`               | `string \| undefined`      | Missing / unconfirmed start; **`undefined` at root is OK**. Same chain-argument failures as `sync`                             |
| `next`                          | `next(rev, { chain }?)`               | next rev (`string`)        | No next yet; unconfirmed start or unconfirmed successor. Same chain-argument failures as `sync`                                |
| `last`                           | `last(rev, { chain }?)`               | Spent tip rev (`string`)   | Unspent tip; mempool-only spend; unconfirmed start/result. Same chain-argument failures as `sync`                              |
| `txIdToBlockTime`                | `txIdToBlockTime(txId, { chain }?)`   | block time                 | Unconfirmed or missing tx. Same chain-argument failures as `sync`                                                              |
| `txIdToBlockHeight`              | `txIdToBlockHeight(txId, { chain }?)` | height                     | Unconfirmed or missing tx. Same chain-argument failures as `sync`                                                              |
| `txIdToBlockHash`                | `txIdToBlockHash(txId, { chain }?)`   | block hash                 | Unconfirmed or missing tx. Same chain-argument failures as `sync`                                                              |
| `getBlockHash`                   | `getBlockHash(height, { chain }?)`    | hash                       | Negative or **future** height on that chain; missing block. Same chain-argument failures as `sync`                             |
| `getBlockHeight`                 | `getBlockHeight(hash, { chain }?)`    | height                     | Unknown hash. Same chain-argument failures as `sync`                                                                           |
| `getRawTransaction`              | `getRawTransaction(txId, { chain }?)` | hex                        | Unconfirmed / missing. Same chain-argument failures as `sync`                                                                  |
| `getRawBlock` / `getBlockHeader` | `(blockHash, { chain }?)`             | hex                        | Unknown hash. Same chain-argument failures as `sync`                                                                           |
| `getTXOs`                        | `getTXOs(q, { chain }?)`              | revs or records            | No stabilizer; future/negative height on that chain; stabilizer changed during the read; query failure; `isSpent`, `isConfirmed`, `orderBy: "timestamp"`, or a `chain` key inside `q` |
| `getOTXOs`                       | `getOTXOs(q, { chain }?)`             | revs or records            | Same as `getTXOs`. Sets `isObject: true` and does not filter on spentness                                                      |

`getUTXOs` and `getOUTXOs` are not exposed inside a contract. `getOTXOs` is `getTXOs` with `isObject: true`, not an unspent filter. `InnerTXOQuery` has no `isSpent`, no `isConfirmed`, and no `orderBy: "timestamp"`; passing those keys invalidates.

**`latest` is not exposed** on InnerComputer (the live tip is inherently non-deterministic under chain extension).

### Detailed notes

#### `sync` / `decode` / `load`

```ts
type ChainRead = { chain?: 'LTC' | 'BTC' | 'DOGE' | 'PEPE' | 'WOJAK' }

sync(location: string): Promise<any>
sync(location: string, options: ChainRead): Promise<any>
decode(txId: string): Promise<TransitionJSON>
decode(txId: string, options: ChainRead): Promise<TransitionJSON>
load(location: string): Promise<Record<string, any>>
load(location: string, options: ChainRead): Promise<Record<string, any>>
```

- `sync(location)` deep-clones the object (BigInt-safe) so contracts cannot mutate live graph state. The location’s transaction must be confirmed. One argument is always a location on this computer’s chain, including `sync('BTC')`. A value that is not a revision or transaction id throws `Invalid Rev` and does not invalidate the evaluation. `sync(location, {})` is that same read.
- `sync(location, { chain })` is that same read on another built-in chain. `location` comes first: a transaction id or `txid:vout` on that chain. The published type writes `chain` as `'LTC' | 'BTC' | 'DOGE' | 'PEPE' | 'WOJAK'`. Any other case is accepted at runtime and read as that id. The node is `remoteChains` for that uppercase id on the computer that is evaluating the contract. The contract cannot pass a URL. The computer’s own chain name reads this chain, same as one argument. A location that is not a transaction id or revision invalidates the evaluation when `chain` is set. So do a second argument that is not a plain object, an unknown key, a third argument, an unknown chain, a chain that was not configured, a `chain` that is not a string, a missing or unconfirmed transaction, and a node that does not answer. The JSON does not include the node URL, and it has no methods. Calling one throws a normal JavaScript error and does not invalidate. `_rev` stays `txid:vout`. The evaluating computer is built with `remoteChains`; see [constructor](../Computer/constructor.md) and [sync](../Computer/sync.md).
- The other methods take that same object. Omit the argument to read this computer. The second argument is required when it is passed, so `undefined` is not a home read. The rules, including one-argument calls, `load`, and returned revisions, are in [Cross-chain reads](./cross-chain.md).
- `decode` requires a confirmed Bitcoin Computer transaction on the chain being read.
- `load` accepts a module rev (`txId:outputIndex`); the deploy transaction must be confirmed on the chain being read.
- Missing or unconfirmed targets invalidate the evaluation.

```ts
class Reader extends Contract {
  async readN(location: string) {
    const obj = await computer.sync(location, { chain: 'BTC' })
    return obj.n
  }
}
```

#### `getAncestors`

```ts
getAncestors(location: string): Promise<string[]>
getAncestors(location: string, options: ChainRead): Promise<string[]>
```

- Starting location must be confirmed.
- An empty array is a stable result when there are no ancestors; it does **not** require special “allow null” handling (empty arrays are not nullish).

#### `first` / `prev` / `next` / `last`

```ts
first(rev: string): Promise<string>
first(rev: string, options: ChainRead): Promise<string>
prev(rev: string): Promise<string | undefined>
prev(rev: string, options: ChainRead): Promise<string | undefined>
next(rev: string): Promise<string>
next(rev: string, options: ChainRead): Promise<string>
last(rev: string): Promise<string>
last(rev: string, options: ChainRead): Promise<string>
```

- **`first`**: starting rev must be confirmed; returns the creation revision.
- **`prev`**: starting rev must be confirmed. `undefined` at the **confirmed root** is stable and does **not** invalidate. This is the only nullish success path among these helpers.
- **`next`**: “no successor yet” is transient → **invalidates**. A mempool-only successor also invalidates; the returned next rev must be confirmed.
- **`last`**: does **not** mean “current unspent tip”. An unspent tip yields `undefined` from the underlying API and **invalidates**. A definite last is the tip of a lineage whose tip is **spent in a confirmed transaction** (e.g. after a confirmed `delete`). Use this for terminal escrow checks, not for reading the live tip.

#### Block and time helpers

```ts
txIdToBlockTime(txId: string): Promise<bigint>
txIdToBlockTime(txId: string, options: ChainRead): Promise<bigint>
txIdToBlockHeight(txId: string): Promise<number>
txIdToBlockHeight(txId: string, options: ChainRead): Promise<number>
txIdToBlockHash(txId: string): Promise<string>
txIdToBlockHash(txId: string, options: ChainRead): Promise<string>
getBlockHash(height: number): Promise<string>
getBlockHash(height: number, options: ChainRead): Promise<string>
getBlockHeight(hash: string): Promise<number>
getBlockHeight(hash: string, options: ChainRead): Promise<number>
getRawTransaction(txId: string): Promise<string>
getRawTransaction(txId: string, options: ChainRead): Promise<string>
getRawBlock(blockHash: string): Promise<string>
getRawBlock(blockHash: string, options: ChainRead): Promise<string>
getBlockHeader(blockHash: string): Promise<string>
getBlockHeader(blockHash: string, options: ChainRead): Promise<string>
```

- Unconfirmed transactions cannot be observed as stable times/heights/hashes.
- `getBlockHash` rejects negative heights and heights **greater than that chain’s current tip** (future blocks are non-deterministic). The tip is the chain named by `chain`, or this computer’s chain when `chain` is omitted.

#### `getTXOs` and `getOTXOs`

```ts
getTXOs(q: InnerTXOQuery): Promise<string[] | TXORecord[]>
getTXOs(q: InnerTXOQuery, options: ChainRead): Promise<string[] | TXORecord[]>
getOTXOs(q: InnerTXOQuery): Promise<string[] | TXORecord[]>
getOTXOs(q: InnerTXOQuery, options: ChainRead): Promise<string[] | TXORecord[]>
```

These are the only list methods on the in-contract `computer`. `getOTXOs` calls `getTXOs` with `isObject: true`. It does not filter on spentness: a later spend must not drop a row that was visible at the stabilizer. `getUTXOs` and `getOUTXOs` exist only on the outer `Computer`.

Inside a contract the query **must** include one stabilizing filter:

- `lteBlockHeight` — must be ≤ that chain’s current tip (not in the future)
- `blockHeight` — must be ≤ that chain’s current tip
- `blockHash` — fixed historical block on that chain

Queries without a stabilizer, or with a future/negative height, invalidate. An empty result is valid only when the stabilizing height is already inside the indexed prefix. A stabilizer ahead of `GET /indexed-tip`, or a missing or incomplete cursor set, invalidates.

`limit`, `offset`, and `blockIndex` must be non-negative integers. `orderBy` must be `rev` (the default). `order` is `ASC` or `DESC`. `isSpent`, `isConfirmed`, and `orderBy: "timestamp"` are not part of `InnerTXOQuery` and invalidate.

In-contract `getTXOs` calls the same [`Computer.getTXOs`](../Computer/index.md#query-outputs) used off chain. That method reads the match set in `rev` order in one request. With no `limit`, a successful result is **every** match. An explicit `limit` and `offset` is a window of that ordered set. A failed request, including a query-limit rejection, a rate limit, or a dropped connection, invalidates the transition instead of returning a shorter list. The same is true if the stabilizer's best-chain hash changes during the read. See [Query limit](../../Node/operations.md#query-limit).

### Usage notes & best practices

1. **Confirm before query.** Deploy modules, create objects, update or delete tips, then wait for confirmation before contract methods that call InnerComputer on those locations.
2. **Prefer `prev` / `getAncestors` / `first` for history walks.** Use `next` only when a confirmed successor must exist (e.g. deposit pre/post pair).
3. **Do not treat `last` as “latest live tip”.** For terminal claims, spend the tip (e.g. `delete`) and wait for confirmation, then call `last`.
4. **`try/catch` does not soft-fail invalidation.** Catching the throw still rejects the transition if the evaluation frame is invalid. Public errors always end with a **single** “Accessing non-existent…” suffix (policy reasons and missing locations alike). A confirmed rejection a contract can catch (`ConfirmedBytesError`) is a new frozen error on each read, and its class is frozen, so a contract cannot change what a later read gets.
5. **Stabilize TXO queries** with `lteBlockHeight`, `blockHeight`, or `blockHash`.
6. **Off-chain code** using the outer `Computer` may still see mempool data; only the in-contract `computer` global enforces these rules.
7. **Escrow / multi-step apps:** after cancel, settle, or `delete`, wait for confirmation before a follow-up contract call that depends on `last`, deposit deltas via `next`, or confirmed history (see [Sandbox & Inner Computer – Practical implications](./sandbox-and-inner-computer.md#practical-implications)).

This API, together with `Contract` property rules, enables verifiable on-chain logic while keeping evaluations fail-closed under non-deterministic observations.
