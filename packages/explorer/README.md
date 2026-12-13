<div align="center">
  <img src="./imgs/explorer.png" alt="nft-app-screenshot" border="0" style=""/>
  <h1>Bitcoin Computer Explorer</h1>
  <p>
    Look at the chain, create a smart contract, and call its methods
    <br />
    <a href="http://explorer.bitcoincomputer.io/">demo</a> &#183; <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The explorer is the website where you look at a chain: its blocks, its transactions, and its smart objects. A smart object is an on-chain instance of a class. An app object is a smart object whose class has a `render()` method that draws its own view. You can open an object, read its state, and call its methods. The Playground is the quickest way to create one in the browser.

## Demo

[http://explorer.bitcoincomputer.io/](http://explorer.bitcoincomputer.io/)

## Prerequisites

You need to have [git](https://www.git-scm.com/) and [node.js](https://nodejs.org/) installed. For the local walkthrough you also need [docker](https://www.docker.com/), because the node runs in Docker.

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
```

</font>

## Try it locally

Leave each server running in its own terminal. The steps below use Litecoin regtest.

An origin is the scheme, host, and port of a page, for example `http://localhost:1032`. Open the explorer and the wallet on `localhost`, not `127.0.0.1`. Browsers store those two names separately, so a drawer opened from `127.0.0.1` cannot find the wallet you created on `localhost`.

The wallet drawer is the wallet's own page, shown in an iframe on the explorer. You type the wallet password once for that page. After a reload or after you close the tab, the next visit asks again. When the explorer asks the wallet to sign, the drawer shows a confirmation card before it signs. The explorer does not receive the recovery phrase.

### 1. Start the node

Follow [Start a local regtest node](../node/README.md#start-a-local-regtest-node). From `packages/node`:

```sh
npm run up
```

### 2. Start the sandbox

Follow [Usage](../user-content/README.md#usage). From `packages/user-content`:

```sh
npm start
```

### 3. Start the wallet and create one

```sh
cd packages/wallet
cp .env.local.example .env
npm run start
```

The log prints `http://localhost:1033/`. Open that address.

Click **Create a wallet**. Write down the 12 words. They are shown only once. Check **I have written down this phrase**. Enter a password of at least 8 characters, enter it again, and click **Save wallet**. The sidebar shows **Address**. Copy it.

### 4. Fund that wallet

On the wallet page, click **Fund** in the sidebar. That button is shown on regtest. It calls `computer.faucet(1e8)`, which asks the node for 1 LTC, and the balance on the page updates. The other way is to copy **Address** and, from `packages/node`, run `npm run fund ltc <address>`. That command mines one block to the address, then 100 more so the coin can be spent. See [Fund the wallet](../node/README.md#fund-the-wallet).

### 5. Start the explorer

```sh
cd packages/explorer
cp .env.local.example .env
npm run start
```

Open http://localhost:1032.

### 6. Connect the wallet

Click **Connect wallet**. The drawer asks for the password once. The button changes to **Disconnect**. You are not asked for the password again until you reload or close the tab.

### 7. Create a Counter

Click **Playground** in the navigation. The wallet stays unlocked on that page, so the password is not asked again. Click the **Counter** example (or **Load Counter example**). Click **Create object**.

The drawer shows the confirmation card. Click **Confirm**. The page says **Object created** and links to the object. Open it. **State** shows `n` as `0`.

### 8. Call inc

On the object page, under **Methods**, click `inc`, then click **Call method**. Confirm in the drawer. You are not asked for the password again. **State** then shows `n` as `1`.

## Creating objects

The Playground creates an object in the browser. A script or another app can also create one by calling `computer.new`, or by calling `computer.encode` with an expression such as `new Counter()` and then broadcasting that transaction.

## App objects

An app object is a smart object whose class has a `render()` method. The explorer sends that method and the object's data to the sandbox, and shows the result in the **App** section. `render()` has to return a string or a DOM node to appear there. A string is inserted as HTML, so plain text shows as text and a string of tags is drawn as HTML. A DOM node is added inside the sandbox page. Any other return value leaves the **App** section empty.

In the Playground, on **Create**, replace the editor text with:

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

Click **Create object** and **Confirm**. Open the object. The **App** section shows `Hello world`. That iframe is loaded from http://127.0.0.1:1040/sandbox.html. It cannot read the explorer page or the wallet.

## Usage

### Remote node

```bash
cd packages/explorer
cp .env.remote.example .env
npm run start
```

Open http://localhost:1032. You still need a user-content host. `https://bcusercontent.io` in `.env.example` is a placeholder, not a running host. For a local sandbox, set `USER_CONTENT_ORIGIN=http://127.0.0.1:1040` and start user-content as in the walkthrough.

### Local node

Follow [Try it locally](#try-it-locally).

## Configuration

Local development (`.env.local.example`):

```bash
VITE_URL=http://127.0.0.1:1031
VITE_CHAIN=LTC
VITE_NETWORK=regtest
VITE_PORT=1032
USER_CONTENT_ORIGIN=http://127.0.0.1:1040
```

`VITE_URL` is the node. `USER_CONTENT_ORIGIN` is the sandbox origin. To use the public regtest node instead, set `VITE_URL=https://rltc.node.bitcoincomputer.io` and leave `USER_CONTENT_ORIGIN` on a host you run.

## Fund the wallet

On regtest, click **Fund** on the wallet at http://localhost:1033. That calls `computer.faucet(1e8)`. From `packages/node`, `npm run fund ltc <address>` is the other way. See [Fund the wallet](../node/README.md#fund-the-wallet).

## Security and deployment

Playground code and `render()` run in the user-content sandbox. The node stores and serves the chain, and the wallet holds the key. Point `USER_CONTENT_ORIGIN` at the sandbox, and keep the wallet on its own origin.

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
