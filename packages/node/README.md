<div align="center">
  <img src="./imgs/bitcoin-computer-node@1x.png" alt="bitcoin-computer-logo" border="0" style="max-height: 180px"/>
  <h1>Bitcoin Computer Node</h1>
  <p>
    A Bitcoin and Litecoin Node Optimized for Advanced Applications
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The Bitcoin Computer Node is the backend the wallet, the explorer, and the DEX call. It is a Bitcoin or Litecoin node plus a Postgres index. Start it and leave it running before the apps.

## Features

- Query for the balance, the UTXO set, and the list of transactions of an address
- Multiplatform Docker images (linux/amd64, linux/arm/v7, linux/arm64)
- Allow and deny access to Bitcoin RPC endpoints using a regular expression
- Filter IP addresses by country
- Enforce allowlist and denylist
- Optimized for development, you can run large test suites on regtest
- Synchronizes in parallel
- All functionality of a Bitcoin node (build, sign, and broadcast txs, rpc)
- Easy to use and powerful [client side library](../lib/README.md).

## Prerequisites

You need to have [git](https://www.git-scm.com/), [node.js](https://nodejs.org/) and [docker](https://www.docker.com/) installed.

## Installation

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

## Start a local regtest node

From the monorepo root, move into this package, copy the Litecoin regtest examples, and start the node. The files live in `chain-setup/LTC/regtest/`.

```sh
cd packages/node
cp chain-setup/LTC/regtest/.env.example .env
cp chain-setup/LTC/regtest/litecoin.conf.example litecoin.conf
npm run up
```

`npm run up` stays in the foreground. Leave that terminal open. It starts Postgres, Litecoin, and the API. The API listens on http://127.0.0.1:1031. It mounts the `litecoin.conf` you copied. `BITCOIN_RPC_PASSWORD` in `.env` matches the `rpcauth` line in that file.

From another terminal, check that it is up:

```sh
curl -s http://127.0.0.1:1031
```

A running node includes `Status: Healthy`. If curl cannot connect, the node is not up.

## Fund the wallet

With the node running, from this directory:

```sh
npm run fund ltc <address>
```

`<address>` is the address on the wallet page (http://localhost:1033 in local development) after you unlock. The command mines one block to that address, then 100 more blocks so the coinbase can be spent. It prints `Funded <address>.`

## Documentation

Have a look at the [docs](https://docs.bitcoincomputer.io/node/).

## OFAC SDN list

On mainnet the node reads `/var/lib/bcn/sdn-list.json`. Compose mounts `./sdn` (or `SDN_LIST_DIR`) at `/var/lib/bcn`. Put `sdn-list.json` in that directory. Replacing the file updates the next broadcast. An image rebuild does not delete it. Regtest and testnet do not read it. Refresh steps are in `@bitcoin-computer/sdn-screen`.

## Database

Postgres data lives in a Docker volume named `bcn-db-<chain>-<network>`. Litecoin regtest uses `bcn-db-LTC-regtest`. Each chain and network has its own volume.

`npm run clean` deletes those volumes for every chain and network, and it succeeds when none exist. It also stops the containers and removes the blockchain data. To drop one database, run `npm run down`, then `docker volume rm bcn-db-<chain>-<network>`.

A `chain-setup/<chain>/<network>/db-data` directory from an older checkout is no longer used. After upgrading, the node indexes the chain once into the new volume. That directory can be deleted.

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## Development Status

See [here](https://github.com/bitcoin-computer/monorepo/tree/main/packages/lib#development-status).

## License

This software is licensed under the MIT License. See the [LICENSE.md](./LICENSE.md) file.

This software includes patented technology that requires payment for use on mainnet or production environments. Please review the [LEGAL.md](./LEGAL.md) file for details on patent usage and payment requirements.
