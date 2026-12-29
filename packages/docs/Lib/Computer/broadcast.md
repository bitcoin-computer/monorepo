# broadcast

_Broadcasts a Bitcoin transaction._

## Type

```ts
;(tx: NakamotoJS.Transaction) => Promise<string>
```

### Parameters

#### `tx`

A NamamotoJS [transaction](https://github.com/bitcoin-computer/monorepo/blob/main/packages/nakamotojs/ts_src/transaction.ts) object.

### Return Value

If the broadcast is successful, it returns the transaction id. Otherwise, an error is thrown.

An owner of each object and coin that the transaction spends has to [sign](./sign.md) it first. If a signature is missing, nothing is sent and an error with the name `MissingSignatureError` says which outputs are not signed for. Its `outputs` property is the list of their revisions.

## Example

:::code source="../../../lib/test/lib/computer/broadcast.test.ts" :::

<a href="https://github.com/bitcoin-computer/monorepo/blob/main/packages/lib/test/lib/computer/broadcast.test.ts" target=_blank>Source</a>
