# constructor

_Creates an instance of the `Computer` class._

## Type

```ts
new (config: {
  chain?: 'LTC' | 'BTC' | 'DOGE',
  network?: 'mainnet' | 'testnet' | 'regtest',
  mnemonic?: string,
  path?: string,
  passphrase?: string
  addressType?: 'p2pkh' | 'p2wpkh' | 'p2tr',
  address?: string,
  publicKey?: string,
  url?: string,
  satPerByte?: number,
  moduleStorageType?: 'taproot' | 'multisig',
  remoteChains?: Partial<Record<'LTC' | 'BTC' | 'DOGE', { url: string }>>,
}) => Computer
```

### Parameters

#### `config`

A configuration object with the properties listed below. All properties are optional.

{.compact}
| Key | Description | Default |
|--------------|--------------------------------------------------------------|--------------------------------------|
| chain | Target blockchain | `LTC` |
| network | Target network | `regtest` |
| mnemonic | BIP39 mnemonic phrase | Random phrase |
| path | BIP32 path | `m/44'/1'/0'` |
| passphrase | BIP32 passphrase | `''` |
| addressType | Address type. When `address` is set and this is omitted, `p2pkh`, `p2wpkh`, or `p2tr` is read from the address. Without a public key, a value that does not match the address throws. | `p2pkh` |
| address | Watch-only payment address. No mnemonic is stored or generated, and change is paid here. A mnemonic, path, or passphrase together with `address` throws. P2SH, P2WSH, and any other witness version are refused. | omitted |
| publicKey | Compressed public key hex. Only with `address`, and it must match that address. It is the owner when a new object does not set `_owners`. Without it, a new object must set `_owners` or it fails with `This computer has no public key`. | omitted |
| url | Url of a Bitcoin Computer Node | `https://rltc.node.bitcoincomputer.io` |
| satPerByte | Fee in satoshi per byte | `2` |
| moduleStorageType | Store JavaScript modules on Taproot (`taproot`) or bare multisig (`multisig`). Taproot (default where available) produces *no* hygiene dust outputs for the module encoding txs and supports larger modules (with SegWit discount) but uses a two-tx pattern with a `BC` protocol witness envelope. Multisig uses single-tx cleartext `{ ept }` data outputs (with hygiene dust). Choose based on minimization goals and high-throughput single-tx UX needs. See [deploy](./deploy.md) and [Fees](../../fees.md) "User Choices..." section. | `taproot` |
| remoteChains | Other built-in chains a contract may read. Each key is the uppercase chain id. Each entry is `{ url }` for one node: absolute `http` or `https` origin, optional port, no userinfo, path, query, hash, or trailing slash. A lowercase key, an unknown chain, the computer’s own chain, or a bad URL throws from `new Computer`, before a contract runs. The type cannot exclude the computer’s own chain, because that depends on `chain`. Set `url` for this computer. Omitted means contracts cannot read another chain. See [Cross-chain reads](../Contract/cross-chain.md). | omitted |

### Return Value

An instance of the `Computer` class

### Reading another chain from a contract

`remoteChains` is host configuration. A contract passes the chain in an object, for example `computer.sync(location, { chain: 'BTC' })` or `computer.getTXOs(query, { chain: 'BTC' })`. It cannot pass the node URL. Do not put this computer’s own chain in the map. The first argument stays a location, a block hash, a height, or a query on this computer’s chain when the object, or its `chain`, is omitted.

```ts
const ltc = new Computer({
  chain: 'LTC',
  url: ltcUrl,
  remoteChains: {
    BTC: { url: btcUrl },
  },
})
```

The in-contract calls are documented in [Cross-chain reads](../Contract/cross-chain.md). `sync`’s return value is also described on [sync](./sync.md).

## Examples

:::code source="../../../lib/test/lib/computer/constructor.test.ts" :::

<a href="https://github.com/bitcoin-computer/monorepo/blob/main/packages/lib/test/lib/computer/constructor.test.ts" target=_blank>Source</a>
