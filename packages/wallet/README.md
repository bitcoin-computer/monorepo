<div align="center">
  <h1>Bitcoin Computer Wallet</h1>
  <p>
    A Bitcoin and Litecoin Wallet for Payments and Smart Contracts
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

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

The wallet is an origin of its own. It keeps the seed in an encrypted IndexedDB vault on that origin. Creating a wallet always requires a password of at least 8 characters (scrypt and AES-GCM). When the browser supports WebAuthn PRF, the same seed can also be stored as a passkey copy. Unlock always offers the password, and offers the passkey when this device has one. The relying party id is the wallet host. Smart objects do not run on this page.

Apps that open the drawer must be on the same site as the wallet. Browsers partition storage by site, so a drawer on another site cannot read this vault. Localhost ports are the same site. `127.0.0.1` and `localhost` are not. Do not serve the wallet on the user-content origin.

The drawer is this app at `/drawer`. An app does not hold the seed. It sets `WALLET_ORIGIN` to this origin (http://localhost:1033 in local development) and opens `/drawer` in an iframe. List that app's origin in `FRAME_ANCESTORS`, or the browser refuses the frame. The local example includes the explorer on port 1032 and the DEX on port 1030. The user unlocks with the password and confirms in the drawer. The app then broadcasts the signed transaction.

### Local development

Run the commands below and open [http://localhost:1033](http://localhost:1033). This process is the wallet. Vite prints `http://127.0.0.1:1033/`. Open `http://localhost:1033` instead. `127.0.0.1` is a different site, so a page opened there cannot use this drawer. The explorer in local development is [http://localhost:1032](http://localhost:1032). Open that on `localhost` too.

<font size=1>

```bash
cp .env.local.example .env
npm run start
```

</font>

`.env.local.example` uses Litecoin regtest and `NODE_URL=http://127.0.0.1:1031`. `.env.remote.example` uses the public regtest node instead. `.env.example` is the production shape: Litecoin mainnet, with `https://wallet.bitcoincomputer.io` as the default origin a self-hoster replaces.

To serve a production build on the same port:

<font size=1>

```bash
npm run build:prod
npm run serve
```

</font>

`serve` reads `WALLET_ORIGIN`, `NODE_URL`, `USER_CONTENT_ORIGIN`, `FRAME_ANCESTORS`, `CHAIN`, `NETWORK`, `WALLET_PORT`, and `SDN_LIST_FILE` from the environment, and from `.env` when a key is not already set. `CONNECT_SRC` and `SDN_LIST_FILE` are optional.

The key page does not allow `unsafe-eval` and does not set `report-uri` or `report-to`. The library's caught constructor probes would otherwise be reported. Its `frame-src` is the wallet origin, so the drawer can load `/frame.html`. `/frame.html` is a separate document. Its response header allows `unsafe-eval`, lists the wallet origin in `script-src` (a null origin does not match `'self'`), sets `frame-ancestors` to the wallet origin plus `FRAME_ANCESTORS`, and sets `sandbox allow-scripts`. It does not set `Cross-Origin-Opener-Policy`. The frame and the drawer both set `Cross-Origin-Embedder-Policy: require-corp`. A drawer with that policy cannot load a frame that omits it. `serve` sets `Cross-Origin-Opener-Policy` on the drawer only. Opening the frame URL directly cannot read the wallet's storage. Production (CloudFront) must send that same frame header, plus `Access-Control-Allow-Origin: *` and `Cross-Origin-Resource-Policy: cross-origin`. A meta tag cannot set `sandbox`.

### Docker

This package has no Compose file. In a workspace checkout, build the static files with the `build:prod` command above, copy `stack/.env.example` to `stack/.env`, set the origins, and follow [stack/README.md](../../../stack/README.md).

### Configuration

| Key | Role |
| --- | --- |
| `WALLET_ORIGIN` | Origin of this app. The passkey relying party id is its host. |
| `NODE_URL` | Bitcoin Computer node the wallet talks to. |
| `FRAME_ANCESTORS` | Space-separated origins allowed to frame the wallet (`Content-Security-Policy` `frame-ancestors`). |
| `CHAIN` | `LTC` for launch. |
| `NETWORK` | `mainnet` in production, `regtest` in local development. |
| `WALLET_PORT` | Host and container port. Default `1033`. |
| `CONNECT_SRC` | Optional. Space-separated URLs. Each origin is added to `connect-src` and published in `/config.js`. Unset adds nothing. Compose passes the value through. An entry that contains `;` or `,` is refused. |
| `SDN_LIST_FILE` | File `serve` returns for `GET /sdn-list.json`. Default `packages/node/sdn/sdn-list.json`, the same path as the dev server. Compose mounts `SDN_LIST_DIR` (default `packages/node/sdn`) at `/var/lib/bcn` and sets this to `/var/lib/bcn/sdn-list.json`. |
| `VITE_SDN_LIST_URL` | Optional URL the wallet fetches instead of `/sdn-list.json`. Vite reads it when the app is built, so set it before `npm run build:prod`. A list on another origin has to be in `CONNECT_SRC`, or the page's content security policy blocks the fetch. |

The page also accepts `VITE_URL`, `VITE_CHAIN`, and `VITE_NETWORK` as aliases of `NODE_URL`, `CHAIN`, and `NETWORK`.

### Fund the Wallet

See [Fund the wallet](../node/README.md#fund-the-wallet). The address is on the wallet page after you unlock.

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

[node]: https://github.com/bitcoin-computer/monorepo/tree/main/packages/node
