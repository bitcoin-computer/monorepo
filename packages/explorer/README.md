<div align="center">
  <img src="./imgs/explorer.png" alt="nft-app-screenshot" border="0" style=""/>
  <h1>Bitcoin Computer Explorer</h1>
  <p>
    Look at the chain, create a smart contract, and call its methods
    <br />
    <a href="http://explorer.bitcoincomputer.io/">demo</a> &#183; <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The explorer shows blocks, transactions, and smart objects. A smart object is an on-chain instance of a class. You create one in the Playground and call its methods from the object page.

The wallet drawer is the wallet's own page, shown in a frame on the explorer. You type the wallet password once. After a reload or after you close the tab, the next visit asks again. Every transaction still shows a confirmation card (inputs, outputs, the fee, Confirm, and Decline). The explorer never sees your seed.

An origin is the scheme, host, and port of a page, for example `http://localhost:1032`. Open the explorer and the wallet on `localhost`, not `127.0.0.1`. Browsers store those two names separately, so a drawer opened from `127.0.0.1` cannot find the wallet you created on `localhost`.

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

### 1. Start the node

```sh
cd packages/node
cp chain-setup/LTC/regtest/.env.example .env
cp chain-setup/LTC/regtest/litecoin.conf.example litecoin.conf
npm run up
```

`npm run up` stays in the foreground. Leave that terminal open. It starts Postgres, Litecoin, and the API. The API listens on http://127.0.0.1:1031.

From another terminal:

```sh
curl -s http://127.0.0.1:1031
```

A running node includes `Status: Healthy`. If curl cannot connect, the node is not up. Details are in the [node README](../node/README.md).

### 2. Start user-content

User-content is the sandbox. Playground code and an app object's `render()` run there, on a separate origin, so that code cannot read the wallet or the explorer.

```sh
cd packages/user-content
npm start
```

The log line `user-content http://127.0.0.1:1040 listening on 1040` means it is up. There is no page at http://127.0.0.1:1040/. Embedders load http://127.0.0.1:1040/sandbox.html.

```sh
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:1040/sandbox.html
```

That prints `200`.

### 3. Start the wallet and create one

```sh
cd packages/wallet
cp .env.local.example .env
npm run start
```

The log prints `http://localhost:1033/`. Open that address.

Click **Create a wallet**. Write down the 12 words. They are shown only once. Check **I have written down this phrase**. Enter a password of at least 8 characters, enter it again, and click **Save wallet**. The sidebar shows **Address**. Copy it.

### 4. Fund that wallet

From `packages/node`, with the node still running, replace `<address>` with the address from the wallet page:

```sh
npm run fund ltc <address>
```

The command mines one block to that address, then 100 more so the coin can be spent. It prints `Funded <address>.` Reload http://localhost:1033. The page asks for the password again. Click **Unlock**. The balance shows 50 LTC.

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

Click **Playground** in the navigation. That stays on this page, so the password is not asked again. Click the **Counter** example (or **Load Counter example**). Click **Create object**.

The drawer shows the confirmation card. Click **Confirm**. The page says **Object created** and links to the object. Open it. **State** shows `n` as `0`.

### 8. Call inc

On the object page, under **Methods**, select `inc` and click **Call method**. Confirm in the drawer. You are not asked for the password again. **State** then shows `n` as `1`.

## App objects

An app object is an object whose class has a `render()` method. The explorer runs that method in the user-content sandbox and shows the result in the **App** section of the object page.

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

Click **Create object** and **Confirm**. Open the object. The **App** section shows `Hello world`. That frame is loaded from http://127.0.0.1:1040/sandbox.html. It cannot read the explorer page or the wallet.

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

Fund the wallet you created at http://localhost:1033. Copy **Address** from that page, then from `packages/node` run `npm run fund ltc <address>`. See [Fund the wallet](../node/README.md#fund-the-wallet).

## Security and deployment

Playground code and `render()` run in the user-content sandbox, not in the node and not in the wallet. The node does not evaluate that JavaScript. Do not point `USER_CONTENT_ORIGIN` at the wallet origin.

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
