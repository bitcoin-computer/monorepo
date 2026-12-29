---
order: -30
icon: light-bulb
---

# How it Works

The Bitcoin Computer protocol associates JavaScript values with the outputs of Bitcoin transactions that contain JavaScript expressions.

## Storing Values

To compute the value associated with an output, the expression is first evaluated. If the expression evaluates to a basic type, this value is associated with the first output. If the value is nested and contains multiple sub-objects, each sub-object is associated with a separate output.

This simple mechanism makes it possible to store arbitrarily complex JavaScript values in the outputs of a transaction using a highly efficient encoding: Instead of storing a value, an expression is stored that computes the value. This is much more efficient. In fact, it makes it possible to store a value at its optimal compression (see the [Kolmogorov Complexity](https://en.wikipedia.org/wiki/Kolmogorov_complexity)).

### Example

Consider a transaction that contains the JavaScript expression `'0'.repeat(100000)`. In this case the first output of the transaction is associated with a string of 100,000 zeroes.

Note that this encodes a 100,000 character string in just 18 characters.

## Updating Values

Expressions can contain undefined variables. For example, the variable `x` is undefined in the expression `x+4`. It is not possible to evaluate an expression with an undefined variable. For example, a JavaScript interpreter will throw a `ReferenceError` when trying to evaluate `x+4`.

In the Bitcoin Computer protocol, expressions with undefined variables are used to encode data updates. To determine a value for the undefined variables, the undefined variables in an expression must be associated with inputs of the transaction. The protocol will then compute the values associated with the outputs spent. These values are the substituted (aka plugged into) the respective undefined variables. This yields an expression where all variables are defined that can be evaluated. The value returned from this evaluation is associated with the outputs as explained in the previous section.

### Example

![](./static/legend@1x.png)

![](./static/int-example@1x.png)

Consider the transactions on the left. The first is labelled with `1+2`. This expression contains no undefined variables and evaluates to `3`, therefore the output of the first transaction is associated with the value `3`.

The expression `x+4` on the second transaction contains the undefined variable `x`. The input of this transaction is associated with this undefined variable. To compute the value associated with the output of the second transaction, the Bitcoin Computer protocol first computed the value of the output spent, which is `3`. This value is then substituted for `x` in the expression `x+4`. This yields the expression `3+4` which evaluates to `7`. This is the value associated with the output of the second transaction.

<div style="clear: left;"></div>

## The Interface

We call a string of the form `id:num` where `id` is a transaction id and `num` is an output number a revision. The following two functions provide access to the protocol through two main functions:

- `sync` maps a revision to a value.
- `encode` maps an expression and a blockchain environment to a transaction.

## The Inner Computer

Outside the protocol, the library client can create, fund, and broadcast transactions and may read mempool state. **Inside** a smart-contract method, evaluation runs in a restricted sandbox. The only chain-facing API is a global `computer` object (**InnerComputer**): contracts can load other objects, walk revision history, and read confirmed block times, but they cannot write or broadcast.

Those reads must be deterministic. Successful observations have to stay valid as the chain grows; unstable results invalidate the whole evaluation so every honest validator replaying the method gets the same outcome. A `try/catch` inside the contract cannot soft-succeed. Host `console` is available inside contracts only in `dev` / `debug` client mode — **not in `prod`**. This enables patterns such as escrows whose conditions depend on other contracts or on confirmed time.

The full API, confirmation rules, error shape, and sandbox model are documented under [Contract – Querying](./Lib/Contract/index.md#querying-inside-of-a-contract) and [Sandbox & Inner Computer](./Lib/Contract/sandbox-and-inner-computer.md).

## Provenance

If the value returned from _sync_ contains an object, it has extra properties _\_id_, _\_rev_, _\_root_ that specify its location on the blockchain and its provenance.

- The _identity_ of an object, denoted `obj._id`, is a unique identifier that remains unchanged throughout the object's lifecycle. It is set to the transaction and output that the object was associated to when it was first created.
- The _revision_ of an object, denoted `obj._rev`, encodes an object's current location on the blockchain.
- The _root_ of an object, denoted `obj._root`, records whether _obj_ was created in a function call of another object, and if so which object that was.

The root is decided by the code that runs when the object is created:

- If a method or getter of an object `x` is running, the new object gets the root of `x`. This also holds in a nested call: if `pool.pay(token)` calls `token.transfer`, the new object gets the root of `token`. It makes no difference how the caller got `token`: by name, or because a method of `token` passed on, returned or stored its own `this`.
- An object created earlier in the same expression has no `_root` until the transaction is built, but the objects its methods create still join its family. A `new` written in the expression is still its own root. Objects created by its methods get that root, and a further call stays in that same root. If a method of `x` created it, its methods pass on the root of `x` instead.
- In every other case the new object is its own root: `obj._root === obj._id`. This covers a `new` written in the expression, a `new` in an argument (`x.f(new T())`), `new x.constructor(...)`, and a `new` inside a constructor that runs outside any method.
- Only the synchronous part of a method counts. An object created after the first `await` in an async method is its own root. A method that the async method calls on `this` after the `await` counts again, if it is given only primitives and smart objects.

The properties `_id`, `_rev`, `_root`, `_owners`, `_satoshis`, `_readers` and `_url` are only read from and written to an object's own data. A getter or setter with one of these names on a class is ignored.

A field of a smart-object argument is not checked. Array elements are checked, and a plain object there is refused. A plain object's `valueOf` or getter, reached from a field, runs while your method is still active, so a `new` inside it joins your family. A method or getter of a smart object is its own frame. Before using another object's fields, check its `_root` and the type of the values. A missing `_root` fails that check only when the receiver's `_root` is already a string. If the receiver was created in this expression, its `_root` is still unset. The two sides compare equal only when the other object's `_root` is unset too, and that equality is not proof of family. An object from an earlier transaction has a string `_root`, so it does not compare equal.

## Keyword Properties

Smart contracts can contain the keyword properties `_owners`, `_satoshis`, `_url` and `_readers` that determine how the transaction is built. Specifically:

- The `_owners` property of a smart object determines the output script of the output that is associated with it. If it is set to an array of strings that encode public keys, then the output script will be a 1-of-n multisig script with these public keys. If it is set to a string that encodes a Bitcoin Script ASM, then the output is a pay-to-script-hash (P2SH) output for that script, and the script is the redeem script that spends it.
- The `_satoshis` property can be set to a number (bigint) and determines the number of satoshis of the output associated with a smart object. If this property is undefined the output will contain a minimal, non-dust amount of satoshis. An explicit value below the dust threshold is raised to the threshold, and the object shows the raised amount.
- The `_url` and `_readers` properties together control where the metadata (including the JavaScript expression) is stored and whether it is encrypted. There are four combinations:
  - **Neither `_url` nor `_readers`**: The expression and full metadata are stored unencrypted directly in the transaction’s metadata outputs.
  - **Only `_readers`**: The expression and metadata are stored encrypted directly in the transaction’s metadata outputs (only the specified readers can decrypt them).
  - **Only `_url`**: Only a small pointer/hash is stored on-chain in the (still-present) data output(s). The full (unencrypted) metadata is stored on the server at the provided URL. This changes the number of data outputs, and therefore BCDB's fee, from proportional to the size of the expression to a small constant, independent of expression size.
  - **Both `_url` and `_readers`**: The metadata is stored encrypted on the server at the provided URL; only a pointer goes on-chain.

  The `_url` value must be a Bitcoin Computer node (or a compatible server implementing the required secret storage endpoint). These choices (plus use of the module system and `moduleStorageType`) affect how much data is written to the blockchain and therefore BCDB's fee. See the [Fees](./fees.md) page, especially the "Reducing On-Chain Metadata" section.
