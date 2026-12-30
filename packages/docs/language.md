---
order: -35
icon: pencil
---

# Smart Contract Language

Writing smart contracts is all about imposing constraints of future values. These constraints can be local or global. An example of a local constraint is a non-fungible token: These are objects that can change their owners but the data itself typically cannot be changed. A non-fungible token is an example of a class with a non-local constraint: the number of tokens must remain constant across all objects emerging from the same mint.

In order to make it possible to write smart contracts in JavaScript, the Bitcoin Computer library exports a class `Contract` that enforces that whenever a class extends from it, its properties can only be assigned through function calls. This is reminiscent to the behavior of Solidity and makes it possible to write smart contracts in JavaScript.

We call an expression a _smart contract_ if it returns a value that contains only sub-objects whose classes that extend from `Contract`. The function `encode` throws an error if it called with an expression that is not a smart contract. Likewise, the function `sync` throws an error if it is called with a transaction whose expression is not a smart contract.

Inside contract methods, a restricted global `computer` (**InnerComputer**) provides deterministic, confirmed-only chain reads. Transient observations invalidate the evaluation (a `try/catch` cannot soft-succeed); public errors end with a single standard forbidden suffix. Host `console` is available only in `dev` / `debug` client mode — **not in `prod`** (do not rely on `console` in production contracts). See [Contract – Querying](./Lib/Contract/index.md#querying-inside-of-a-contract) and [Sandbox & Inner Computer](./Lib/Contract/sandbox-and-inner-computer.md).

To describe the behavior of `Contract` more precisely, let `obj` be an object of a class that extends from `Contract`. Then an error is thrown if either

1. a property of `obj` is assigned outside of a method of `obj`,
2. a property `_id`, `_rev`, and `_root` is assigned,
3. `this` is assigned to in the constructor of `C`, or
4. a method of `obj` is called with an argument that is not a primitive, a smart object, a mocked object or an array of those. An array may only hold elements: no other property, no getter, and no class of its own. A function would run as the method, and the fields of a plain object would be trusted like those of a smart object. Constructors are not affected.

A method gets its own frozen copy of an array argument, so the caller cannot change it while the method runs, and a method that changes it throws an error. The smart objects in it are the same objects. To change the list, copy it first, and return it if the caller needs it: `list = obj.withMine(list)`. An array that a method stores (`this.items = list`) can be changed.

To initialize objects without violating rule 3. an initialization object can be passed into `super` in a constructor:

```js
class A extends Contract {
  constructor(v1 ... vn) {
    super({
      k1: v1,
      ...
      kn: vn
    })
  }
}
```

This has the same effect as assigning to `this` in a normal JavaScript program

```js
class A {
  constructor(v1 ... vn) {
    this.k1 = v1
    ...
    this.kn = vn
  }
}
```
