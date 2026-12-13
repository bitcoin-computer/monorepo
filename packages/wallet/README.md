<div align="center">
  <h1>Bitcoin Computer Wallet</h1>
  <p>
    A Bitcoin and Litecoin wallet for payments and smart contracts
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The wallet holds your key and asks you to confirm each payment or contract update. Other apps do not hold the key. They open the wallet drawer: this app's page at `/drawer`, shown in a frame. You type your password in that frame. The app then broadcasts the transaction you confirmed.

An origin is the scheme, host, and port of a page, for example `http://localhost:1033`. Open the wallet and the apps on `localhost`, not `127.0.0.1`. Browsers store those two names separately, so a drawer opened from `127.0.0.1` cannot find the wallet you created on `localhost`.

Contract code does not run in the wallet. The explorer runs it in the user-content sandbox. Do not serve the wallet on that origin.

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

You enter the password once on a page. Reloading or closing the tab locks the wallet. The next visit asks again. Each transaction still needs **Confirm** on the confirmation card.

`.env.local.example` uses Litecoin regtest and `NODE_URL=http://127.0.0.1:1031`. `.env.remote.example` uses the public regtest node instead. `.env.example` is the production shape: Litecoin mainnet, with `https://wallet.bitcoincomputer.io` as the default origin a self-hoster replaces.

To serve a production build on the same port:

```bash
npm run build:prod
npm run serve
```

### Fund the wallet

Copy **Address** from this page after you unlock. From `packages/node`, with the node running:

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

`serve` reads `WALLET_ORIGIN`, `NODE_URL`, `USER_CONTENT_ORIGIN`, `FRAME_ANCESTORS`, `CHAIN`, `NETWORK`, `WALLET_PORT`, and `SDN_LIST_FILE` from the environment, and from `.env` when a key is not already set.

## Security and deployment

The seed stays in an encrypted IndexedDB vault on the wallet origin. Creating a wallet uses a password of at least 8 characters (scrypt and AES-GCM). When the browser supports WebAuthn PRF, the same seed can also be stored as a passkey copy. Unlock always offers the password, and offers the passkey when this device has one. The passkey relying party id is the wallet host.

An app sets `WALLET_ORIGIN` to this origin and opens `/drawer` in an iframe. List that app's origin in `FRAME_ANCESTORS`, or the browser refuses the frame. The user unlocks with the password and confirms in the drawer.

The key page does not allow `unsafe-eval` and does not set `report-uri` or `report-to`. Its `frame-src` is the wallet origin, so the drawer can load `/frame.html`. `/frame.html` is a separate document. Its response header allows `unsafe-eval`, lists the wallet origin in `script-src` (a null origin does not match `'self'`), sets `frame-ancestors` to the wallet origin plus `FRAME_ANCESTORS`, and sets `sandbox allow-scripts`. It does not set `Cross-Origin-Opener-Policy`. The frame and the drawer both set `Cross-Origin-Embedder-Policy: require-corp`. `serve` sets `Cross-Origin-Opener-Policy` on the drawer only. Opening the frame URL directly cannot read the wallet's storage. Production (CloudFront) must send that same frame header, plus `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`. A meta tag cannot set `sandbox`.

This package has no Compose file. In a workspace checkout, build the static files with `npm run build:prod`, copy `stack/.env.example` to `stack/.env`, set the origins, and follow the workspace's stack/README.md.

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
