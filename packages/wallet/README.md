<div align="center">
  <h1>Bitcoin Computer Wallet</h1>
  <p>
    A self-custody wallet for payments and smart contracts
    <br />
    <a href="https://bitcoincomputer.io/">website</a> &#183; <a href="https://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The Bitcoin Computer Wallet is a browser wallet for Litecoin and Bitcoin that holds your coins and the smart objects you own. Your recovery phrase is encrypted with your password and never leaves your browser. Apps such as the [explorer](../explorer/README.md) connect to the wallet without ever seeing your keys, and before anything is signed the wallet shows you what the transaction will do to your objects, which coins go in and out, and the fee. You can unlock it with a password or a passkey, and on a local test chain a single click funds it. This README shows how to start the wallet with one command, how to use it, how an app connects to it, how to configure and deploy it, and finally how it protects your keys.

## Quick Start

The wallet needs a Bitcoin Computer node. The [explorer quick start](../explorer/README.md#quick-start) starts a local node, the wallet, and the apps that use it together. With a node running on http://127.0.0.1:1031, run from the monorepo folder:

```sh
cd packages/wallet && npm start
```

Open http://localhost:1033. Use `localhost` rather than `127.0.0.1`, because the browser stores a separate wallet for each address.

Without a `.env` file the wallet uses Litecoin regtest, a private test chain where coins are free, and the local node. Apps on the usual local ports (the DEX on 1030, the explorer on 1032) may connect to it.

## Using the Wallet

- **Create or restore.** Click **Create a wallet** and write down the 12 words. They are shown only once. Check **I have written down this phrase**, choose a password of at least 8 characters, and click **Save wallet**. **Restore a wallet** takes an existing 12-word phrase instead.
- **Fund.** On regtest, click **Fund** in the sidebar to receive 1 LTC of test coins from the node. If that fails, copy **Address** and run `npm run fund ltc <address>` from `packages/node` (see [Fund the Wallet](../node/README.md#fund-the-wallet)).
- **Send.** The **Send** page sends coins to an address. On mainnet it first checks the address against the OFAC sanctions list.
- **Lock and unlock.** Click **Lock** in the sidebar when you are done. Reloading or closing the tab locks the wallet too. To unlock, enter your password, or click **Unlock with a passkey** if you saved one for this wallet.

## Connecting an App

An app shows the wallet's `/drawer` page in an iframe, called the drawer. The explorer and the DEX in this monorepo connect this way through the wallet session in [`@bitcoin-computer/components`](../components). You unlock the drawer once per visit. After that, each time the app asks for a signature the drawer shows a confirmation card:

- the effect of the transaction: the value it returns and the new state of the objects it changes,
- each input and output, with its amount in satoshis,
- the fee,
- **Confirm** and **Decline**.

The wallet signs only after you click **Confirm**, and the app broadcasts the signed transaction. If the app does not send the expression behind the transaction, the card says so and still shows the inputs, outputs, and fee.

For the browser to show the drawer, the app's origin (the scheme, host, and port of its pages) has to be listed in `FRAME_ANCESTORS`. The local defaults already include the DEX and the explorer.

## Configuration

To change a setting, create `.env` in `packages/wallet` and restart. The example files are starting points:

- `.env.remote.example` uses the public Litecoin regtest node instead of a local one.
- `.env.local.example` spells out the local defaults.
- `.env.example` shows the settings of the hosted wallet on Litecoin mainnet.

| Key | Role |
| --- | --- |
| `NODE_URL` | Node the wallet talks to. Default `http://127.0.0.1:1031`. |
| `CHAIN` | `LTC`, `BTC`, `DOGE`, or `PEPE`. Default `LTC`. |
| `NETWORK` | `mainnet`, `testnet`, or `regtest`. Default `regtest` with `npm start` and `mainnet` with `npm run serve`. |
| `WALLET_ORIGIN` | Origin of the wallet. Passkeys are tied to its hostname. Default: the address the page is served from. |
| `WALLET_PORT` | Port. Default `1033`. |
| `FRAME_ANCESTORS` | Space-separated origins allowed to show the drawer. Defaults to the local app ports with `npm start`, and to none with `npm run serve`. |
| `CONNECT_SRC` | Optional. Space-separated URLs the wallet page may call besides the node. An entry that contains `;` or `,` is refused. |
| `SDN_LIST_FILE` | Sanctions list served at `/sdn-list.json`. Default `packages/node/sdn/sdn-list.json`. |
| `VITE_SDN_LIST_URL` | Optional. URL the wallet fetches the sanctions list from instead. Set it before `npm run build:prod`. A list on another origin also has to be in `CONNECT_SRC`. |
| `VITE_EXPLORER_URL` | Explorer the **Play** link opens. Default `http://localhost:1032` with `npm start`. Set it before `npm run build:prod`. |

`VITE_URL`, `VITE_CHAIN`, and `VITE_NETWORK` are accepted as aliases of `NODE_URL`, `CHAIN`, and `NETWORK`.

## Deployment

Build the static files, then serve them on the same port:

```sh
npm run build:prod
npm run serve
```

`npm run serve` uses production defaults (mainnet, and no app may show the drawer), so set your values in `.env` first, starting from `.env.example`. This package's `docker-compose.yml` serves the same build in a container. Give the wallet its own origin, separate from every app and from the [sandbox](../user-content/README.md) that runs app code.

## Security

- **Encrypted recovery phrase.** The recovery phrase is the secret the wallet signs with. scrypt turns your password into an encryption key, and it is slow on purpose so that guessing passwords takes a long time. AES-GCM encrypts the phrase with that key and stores it in the browser's IndexedDB. If the stored bytes are changed, decryption fails, so tampering is detected.
- **Unlocked only in memory.** Unlocking decrypts the phrase into the open page only. **Lock**, a reload, or closing the tab drops it. The encrypted copy, the address, and the public key stay in IndexedDB.
- **Passkeys.** A passkey is a sign-in held by the browser or the device. When the browser supports it, the wallet can store a second encrypted copy of the phrase that a passkey unlocks. The passkey's own secret is never written to IndexedDB. Passkeys are registered for the hostname of `WALLET_ORIGIN`, so a passkey for one host cannot unlock a wallet on another.
- **Separate origin.** Browsers keep each origin's storage apart, so apps that show the drawer cannot read the wallet's data. `frame-ancestors` limits which sites may show the drawer to those in `FRAME_ANCESTORS`.
- **Strict content security policy.** A content security policy is the set of rules the browser enforces for a page: which scripts it may run, which servers it may call, and which sites may embed it. The wallet page does not allow `unsafe-eval`, so it cannot turn strings into code. The effect preview is computed in a hidden iframe at `/frame.html` that may evaluate code but holds no keys. It is served with `sandbox allow-scripts`, so it cannot read the wallet's IndexedDB, and its `script-src` names the wallet origin because a sandboxed page does not match `'self'`.

## Documentation

The [Bitcoin Computer documentation](https://docs.bitcoincomputer.io/) explains how to write smart contracts, how objects and modules work, and the full `Computer` API.

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## Contributing

Contributions are most welcome! If you have found a bug or have an idea for an improvement please create an [issue](https://github.com/bitcoin-computer/monorepo/issues) or a [pull request](https://github.com/bitcoin-computer/monorepo/pulls).

## Development Status

See [here](https://github.com/bitcoin-computer/monorepo/tree/main/packages/lib#development-status).

## License

This software is licensed under the MIT License. See the [LICENSE.md](./LICENSE.md) file.

This software includes patented technology (U.S. Patent Nos. 11,188,911 and 11,694,197 and related family members). The patented technology is currently available under free open terms for all uses. BCDB Inc. reserves the right to introduce paid commercial licensing terms in the future. Transactions created before 2026-06-15 are grandfathered. See [LEGAL.md](./LEGAL.md) for details.
