<div align="center">
  <h1>Bitcoin Computer Wallet</h1>
  <p>
    A Bitcoin and Litecoin wallet for payments and smart contracts
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The wallet holds the key that spends your coins and updates the smart objects you own, and other apps never see that key. A smart object is an on-chain instance of a class. An app shows this wallet's `/drawer` page in an iframe, you unlock it there, and you confirm the transaction on a confirmation card before the wallet signs it. Keep the wallet on its own origin. The sandbox that runs app code is a different origin, `http://127.0.0.1:1040` in local development.

An origin is the scheme, host, and port of a page, for example `http://localhost:1033`. Open the wallet and the apps on `localhost`, not `127.0.0.1`. Browsers store those two names separately, so a drawer opened from `127.0.0.1` cannot find the wallet you created on `localhost`.

## Prerequisites

You need to have [git](https://www.git-scm.com/) and [node.js](https://nodejs.org/) installed.

## Installation

Follow the instructions below to install the [Bitcoin Computer Monorepo](https://github.com/bitcoin-computer/monorepo).

<font size=1>

```sh
# Download the monorepo
git clone https://github.com/bitcoin-computer/monorepo.git

# Move into monorepo folder
cd monorepo

# Install the dependencies
npm install

# Move to the package
cd packages/wallet
```

</font>

## Usage

### Local development

```bash
cp .env.local.example .env
npm run start
```

The log prints `http://localhost:1033/`. Open that address. Do not switch it to `127.0.0.1`.

Click **Create a wallet**. Write down the 12 words. Check **I have written down this phrase**. Enter a password of at least 8 characters, enter it again, and click **Save wallet**. The sidebar shows your address.

Click **Lock** in the sidebar when you are done. Lock drops the unlocked session from memory. That session is what holds the 12-word recovery phrase and can sign. The encrypted copy of the phrase stays in this browser's IndexedDB, together with the address and the public key. Reloading or closing the tab does the same, because the phrase lives only in that session. The next visit shows a password field. Enter the password and click **Unlock**. If you saved a passkey for this wallet and the browser can use it, the page also shows **Unlock with a passkey**.

When an app asks the wallet to sign, the drawer shows a confirmation card. The wallet signs only after you click **Confirm**, and the app broadcasts that signed transaction. If the request includes the expression to run, a hidden iframe at `/frame.html` calls `computer.encode` on that expression before the card appears. Encode runs the contract code and returns an effect: `res` is the value the expression returned, and `env` is the state of the objects the expression updated. The card shows that effect as JSON under the labels `effect.res` and `effect.env`, then each input (the amount in satoshis, a label, and `txid:vout`), each output (the amount and a label), the fee in satoshis, and **Confirm** and **Decline**. The revision ids in that preview belong to the unsigned transaction. The card does not call `computer.sync`, which reads an object only after its transaction is on the chain, and showing that confirmed state is planned. If the request has no expression, the card says that no state preview was attached and still shows the inputs, the outputs, and the fee. The wallet's own **Send** form calls `computer.send` with the unlocked key and does not show this card.

To serve a production build on the same port:

```bash
npm run build:prod
npm run serve
```

### Fund the wallet

On regtest the sidebar shows **Fund**. That button calls `computer.faucet(1e8)`, which asks the node for 100,000,000 satoshis (1 LTC), and the balance on the page updates. If the button reports an error, copy **Address** and, from `packages/node` with the node running, run:

```sh
npm run fund ltc <address>
```

See [Fund the wallet](../node/README.md#fund-the-wallet). The command mines one block to that address, then 100 more so the coin can be spent.

## Configuration

| Key | Role |
| --- | --- |
| `WALLET_ORIGIN` | Origin of this app. A passkey is tied to this host. |
| `NODE_URL` | Bitcoin Computer node the wallet talks to. |
| `FRAME_ANCESTORS` | Space-separated origins allowed to embed the drawer. The local example includes the explorer on port 1032 and the DEX on port 1030. |
| `CHAIN` | `LTC` for launch. |
| `NETWORK` | `mainnet` in production, `regtest` in local development. |
| `WALLET_PORT` | Host and container port. Default `1033`. |
| `CONNECT_SRC` | Optional. Space-separated URLs. Each origin is added to `connect-src` and published in `/config.js`. Unset adds nothing. An entry that contains `;` or `,` is refused. |
| `SDN_LIST_FILE` | File `serve` returns for `GET /sdn-list.json`. Default `packages/node/sdn/sdn-list.json`. |
| `VITE_SDN_LIST_URL` | Optional URL the wallet fetches instead of `/sdn-list.json`. Set it before `npm run build:prod`. A list on another origin has to be in `CONNECT_SRC`. |

The page also accepts `VITE_URL`, `VITE_CHAIN`, and `VITE_NETWORK` as aliases of `NODE_URL`, `CHAIN`, and `NETWORK`.

`serve` reads `WALLET_ORIGIN`, `NODE_URL`, `USER_CONTENT_ORIGIN`, `FRAME_ANCESTORS`, `CHAIN`, `NETWORK`, `WALLET_PORT`, and `SDN_LIST_FILE` from the environment, and from `.env` when a key is not already set. `.env.local.example` is Litecoin regtest with `NODE_URL=http://127.0.0.1:1031`. `.env.remote.example` points that URL at `https://rltc.node.bitcoincomputer.io`. `.env.example` is Litecoin mainnet and sets `WALLET_ORIGIN` to `https://wallet.bitcoincomputer.io`.

## Security and deployment

The recovery phrase is the secret the wallet uses to sign. scrypt turns the password into the encryption key, and it is slow on purpose so that guessing passwords takes a long time. AES-GCM uses that key to encrypt the phrase in IndexedDB, and decryption fails if those stored bytes have been changed, so the wallet can tell the record was tampered with.

A passkey is a sign-in the browser or the device holds. When the browser supports it, you can store a second encrypted copy of the phrase that unlocks with the passkey instead of the password. The passkey's own secret is not written to IndexedDB. The relying party id is the hostname the passkey is registered for. This wallet uses the hostname of `WALLET_ORIGIN`, so a passkey for that host does not unlock a page on another host.

A content security policy is the set of rules the browser enforces for a page: which scripts it may run, which servers it may call, and which pages may embed it. The wallet page does not allow `unsafe-eval`. The hidden `/frame.html` iframe does, because that iframe builds the unsigned transaction, and its `script-src` names the wallet origin because a sandboxed document does not match `'self'`.

`frame-ancestors` is the rule that names the sites allowed to put this page in an iframe. Put each app's origin in `FRAME_ANCESTORS`, or the browser will not show the drawer. The `/frame.html` response adds the wallet origin to that list and sets `sandbox allow-scripts`. Opening `/frame.html` directly cannot read the wallet's IndexedDB.

Build the static files with `npm run build:prod`, copy `.env.example` to `.env`, and this package's `docker-compose.yml` serves that build. Running the wallet together with the explorer, the DEX, and the sandbox is described in the private deployment repository.

## Documentation

Have a look at the [documentation](https://docs.bitcoincomputer.io/).

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## Contributing

Contributions are most welcome! If you have found a bug or have an idea for an improvement please create an [issue](https://github.com/bitcoin-computer/monorepo/issues) or a [pull request](https://github.com/bitcoin-computer/monorepo/pulls).

## Development Status

See [here](https://github.com/bitcoin-computer/monorepo/tree/main/packages/lib#development-status).

## License

This software is licensed under the MIT License. See the [LICENSE.md](./LICENSE.md) file.

This software includes patented technology that requires payment for use on mainnet or production environments. Please review the [LEGAL.md](./LEGAL.md) file for details on patent usage and payment requirements.
