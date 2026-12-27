<div align="center">
  <img src="./imgs/bitcoin-computer-node@1x.png" alt="bitcoin-computer-logo" border="0" style="max-height: 180px"/>
  <h1>Bitcoin Computer Node</h1>
  <p>
    A Bitcoin and Litecoin Node Optimized for Advanced Applications
    <br />
    <a href="http://bitcoincomputer.io/">website</a> &#183; <a href="http://docs.bitcoincomputer.io/">docs</a>
  </p>
</div>

The Bitcoin Computer node is the service the wallet, the explorer, and the DEX call. It runs a Bitcoin or Litecoin node, keeps an index of that chain in Postgres (a database), and serves an API on port 1031. Start it and leave it running before the apps.

## Features

- Ask for an address's balance, its unspent coins, and its transactions
- Multiplatform Docker images (linux/amd64, linux/arm/v7, linux/arm64)
- Allow and deny access to Bitcoin RPC endpoints using a regular expression
- Filter IP addresses by country
- Enforce an allowlist and a denylist
- Run large test suites on regtest, a local chain you can mine on demand
- Synchronize the index in parallel
- The chain daemon builds, signs, and broadcasts transactions and answers RPC
- The [client library](../lib/README.md) talks to this API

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

On mainnet the node reads `/var/lib/bcn/sdn-list.json`. Compose mounts `./sdn` (or `SDN_LIST_DIR`) at `/var/lib/bcn`. Put `sdn-list.json` in that directory. The file stays on the host, so replacing it updates the next broadcast and an image rebuild leaves it in place. Only mainnet reads that file. Refresh steps are in `@bitcoin-computer/sdn-screen`.

## Database

Postgres data lives in a Docker volume named `bcn-db-<chain>-<network>`. Litecoin regtest uses `bcn-db-LTC-regtest`. Each chain and network has its own volume.

`npm run clean` deletes those volumes for every chain and network, and it succeeds when none exist. It also stops the containers and removes the blockchain data. To drop one database, run `npm run down`, then `docker volume rm bcn-db-<chain>-<network>`.

After an upgrade, the index lives in the Docker volume. An old `chain-setup/<chain>/<network>/db-data` directory can be deleted. The node indexes the chain once into the new volume.

## Running the synchronization service

Use a matching node image with both `dist/bcn.supervise.mjs` and
`dist/bcn.sync.es.mjs` and the matching database schema. Upgrade the image
and Compose file together. Run one supervisor per database, with a fixed
worker count. Compose supplies an init process. With another runtime use
the equivalent of `docker run --init`, run `node dist/bcn.supervise.mjs`
directly in the node package, and allow 15 seconds to stop.

The supervisor restarts the process group on recoverable failures. It
requires proof that the old group is gone. An init process reaps orphaned
workers after a crash so this check can succeed. Exit 78 needs investigation.
Check logs, configuration, ownership and database health before starting
again. Avoid an unconditional outer restart loop. Monitor the service and
arrange startup after host maintenance or loss of the supervisor itself.

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## Development Status

See [here](https://github.com/bitcoin-computer/monorepo/tree/main/packages/lib#development-status).

## License

This software is licensed under the MIT License. See the [LICENSE.md](./LICENSE.md) file.

This software includes patented technology (U.S. Patent Nos. 11,188,911 and 11,694,197 and related family members). The patented technology is currently available under free open terms for all uses. BCDB Inc. reserves the right to introduce paid commercial licensing terms in the future. Transactions created before 2026-06-15 are grandfathered. See [LEGAL.md](./LEGAL.md) for details.
