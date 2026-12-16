<div align="center">
  <img src="./imgs/explorer.png" alt="Bitcoin Computer Explorer screenshot" border="0" style=""/>
  <h1>Bitcoin Computer Explorer</h1>
  <p>
    Explore the chain and run smart contracts from your browser
    <br />
    <a href="https://explorer.bitcoincomputer.io/">demo</a> &#183; <a href="https://bitcoincomputer.io/">website</a> &#183; <a href="https://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The Bitcoin Computer Explorer is a web app for looking inside a Bitcoin Computer chain. It shows blocks, transactions, and smart objects, which are on-chain instances of JavaScript classes, and its Playground lets you write a class, create an object, and call its methods without leaving the browser. The explorer never holds your keys: it connects to the [Bitcoin Computer Wallet](../wallet/README.md), which asks you to confirm every transaction before it signs, and code written by app developers runs in a separate [sandbox](../user-content/README.md) that cannot reach the wallet. Below you will find a quick start that runs everything on your machine with four commands, a short tour of what the explorer can do, the configuration options, and how the explorer keeps your keys safe.

## Quick Start

You need [git](https://www.git-scm.com/), [Node.js](https://nodejs.org/), and [Docker](https://www.docker.com/) (the local node runs in Docker).

### 1. Paste This Into Your Terminal

Each `npm start` keeps running in the foreground, so give each one its own terminal. Open every new terminal in the folder where you ran `git clone`.

```sh
# Terminal 1: download the monorepo, install it, and start a local Litecoin regtest node
git clone https://github.com/bitcoin-computer/monorepo.git
cd monorepo
npm install
cd packages/node
cp chain-setup/LTC/regtest/.env.example .env
cp chain-setup/LTC/regtest/litecoin.conf.example litecoin.conf
npm start

# Terminal 2: the sandbox, where app code runs
cd monorepo/packages/user-content && npm start

# Terminal 3: the wallet, at http://localhost:1033
cd monorepo/packages/wallet && npm start

# Terminal 4: the explorer, at http://localhost:1032
cd monorepo/packages/explorer && npm start
```

This starts four programs on Litecoin regtest, a private test chain where coins are free:

| Program | Address | What it does |
| --- | --- | --- |
| [Node](../node/README.md) | http://127.0.0.1:1031 | Stores the chain and serves it to the apps. |
| [Sandbox](../user-content/README.md) | http://127.0.0.1:1040 | Runs code written by app developers, away from the wallet. |
| [Wallet](../wallet/README.md) | http://localhost:1033 | Holds your keys and signs transactions after you confirm them. |
| Explorer | http://localhost:1032 | This app. |

The defaults already point the apps at each other, so there is nothing to configure. Each README linked in the table explains its program in more detail.

### 2. Click Through the Browser

1. **Create a wallet.** Open http://localhost:1033 and click **Create a wallet**. Write down the 12 words, check **I have written down this phrase**, choose a password of at least 8 characters, and click **Save wallet**.
2. **Fund it.** Click **Fund** in the wallet's sidebar. The local node sends the wallet 1 LTC of test coins.
3. **Connect the wallet.** Open http://localhost:1032 and click **Connect wallet**. Enter your password once. The button changes to **Disconnect**.
4. **Create an object.** Click **Playground**, then **Load Counter example**, then **Create object**. The wallet shows what the transaction does. Click **Confirm**.
5. **Call a method.** Open the new object. Under **Methods**, click `inc`, then **Call method**, and confirm. **State** changes `n` from `0` to `1`.

Use the `localhost` addresses above rather than `127.0.0.1`. The browser stores a wallet per address, so a wallet created on `localhost` is not visible on `127.0.0.1`.

## What You Can Do

### Browse the Chain

The home page lists the latest smart objects. You can open blocks, transactions, objects, and modules (JavaScript files stored on chain), and the search bar finds any of them by transaction id, object id, address, or public key.

### Write and Run Smart Contracts

The Playground is an editor for smart contracts. Start from one of the examples (NFT, Token, Counter, or Chat) or paste your own class, then create an object from it or store the code as a module. On an object's page you can read its state and call any of its methods. The wallet asks for confirmation each time.

To create objects from your own code instead of the browser, use `computer.new` from the [Bitcoin Computer library](../lib/README.md). The [documentation](https://docs.bitcoincomputer.io/) explains how.

### Give Objects Their Own View

An object whose class has a `render()` method is an app object. The explorer shows what `render()` returns in the object's **App** section. Return a string of text or HTML, or a DOM node. Try it in the Playground with this class:

```js
class Hello extends Contract {
  constructor() {
    super({ name: 'world' })
  }
  render() {
    return `Hello ${this.name}`
  }
}
```

Create the object, confirm, and open it. The **App** section shows `Hello world`.

## Configuration

Without a `.env` file the explorer uses the local regtest setup from the quick start. To change a setting, create `.env` in `packages/explorer` and restart `npm start`. Settings are read when the server starts, so changing them does not require a new build.

To use the public Litecoin regtest node instead of running your own, copy the example file in both the explorer and the wallet, so both apps talk to the same chain. Then you don't need to start the node in Terminal 1 (still run the clone and `npm install`):

```sh
cp packages/explorer/.env.remote.example packages/explorer/.env
cp packages/wallet/.env.remote.example packages/wallet/.env
```

| Key | Default | Role |
| --- | --- | --- |
| `NODE_URL` | `http://127.0.0.1:1031` | Node the explorer reads from. `VITE_URL` is the same setting. |
| `CHAIN` | `LTC` | Chain. `VITE_CHAIN` is the same setting. |
| `NETWORK` | `regtest` | `mainnet`, `testnet`, or `regtest`. `VITE_NETWORK` is the same setting. |
| `WALLET_ORIGIN` | `http://localhost:1033` | Wallet the explorer connects to. |
| `USER_CONTENT_ORIGIN` | `http://127.0.0.1:1040` | Sandbox that runs Playground code and `render()`. |
| `VITE_PORT` | `1032` | Port of the explorer. |

`.env.example` shows the settings of the hosted explorer on Litecoin mainnet.

## Security

The explorer is built so that neither it nor the code it runs can touch your keys.

- **Keys stay in the wallet.** The wallet is a separate website with its own origin (the scheme, host, and port of a page). The explorer shows it in a panel called the drawer, which is an iframe, and the browser keeps each origin's data apart, so the explorer never receives the recovery phrase or the key.
- **Every transaction is confirmed.** When the explorer needs a signature, the drawer shows a card with the transaction's effect on your objects, the coins going in and out, and the fee. Nothing is signed until you click **Confirm**.
- **The wallet locks with the page.** You enter the password once per visit. Reloading or closing the tab locks the wallet again.
- **App code is sandboxed.** Playground code and `render()` run in the sandbox at `USER_CONTENT_ORIGIN`, in an iframe with `sandbox="allow-scripts"`. That page cannot read the explorer page, call the node, or open the wallet. Keep the sandbox and the wallet on origins different from each other and from the explorer.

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
