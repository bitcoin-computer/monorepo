---
order: -45
icon: server
---

# Node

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

## Usage

### Running a local development node

To start your node at `http://localhost:1031` run the commands below. The node is ready once the log activity subsides. On regtest this will take a few minutes, on mainnet and testnet it can take days or even weeks, depending on your hardware.

<font size=1>

```sh
# Move to node folder
cd packages/node

# Copy the .env file and litecoin.conf file from the examples
cp chain-setup/LTC/regtest/.env.example .env
cp chain-setup/LTC/regtest/litecoin.conf.example litecoin.conf

# Run the node on litecoin regtest
npm run up
```

</font>

!!!
Blockchain data is stored in `packages/node/chain-setup/<chain>/<network>`. Postgres data lives in a Docker volume named `bcn-db-<chain>-<network>` and stores the indexed chain for fast access. An older `db-data` directory in that folder is no longer used. After upgrading, the node indexes the chain once into the new volume, and that directory can be deleted.
!!!

`npm run up` mounts one daemon conf: the file in this directory named by `BITCOIN_CONF_FILE`. For the commands above that file is `litecoin.conf`, and `BITCOIN_RPC_PASSWORD` in `.env` matches its `rpcauth` line. When you generate a new `rpcauth`, put that password in `.env`. Leave `BITCOIN_CONF_HOST_FILE` unset. With it unset, Compose keeps mounting `./${BITCOIN_CONF_FILE}`.

### Several regtest chains

`npm run up:regtest` starts one regtest stack per chain, so a contract can read another chain. The default chains are LTC and BTC. The chain named by `BCN_CHAIN` in `.env` starts first when it is in the list, and it keeps the example host ports, including node port 1031, when those ports are free. Each other chain takes the next free host port. A chain with a line in `.regtest/hosts` publishes those host ports again, including when this command starts it again. The process inside the container still listens on the example port. With the quickstart `.env` and no stacks recorded yet, LTC is `http://127.0.0.1:1031` and BTC is `http://127.0.0.1:1032`.

<font size=1>

```sh
cd packages/node

# LTC and BTC
npm run up:regtest

# A different list. BCN_REGTEST_CHAINS='LTC DOGE' selects chains the same way.
npm run up:regtest -- DOGE PEPE

# Stop every stack up:regtest started, including an earlier list.
npm run down:regtest

# Stop one of those stacks.
npm run down:regtest -- DOGE
```

</font>

For each chain the script copies `chain-setup/<CHAIN>/regtest/.env.example` and `chain-setup/<CHAIN>/regtest/<daemon>.conf.example`. The conf copy is `.regtest/<chain>.conf` under `packages/node` (`.regtest/ltc.conf`, `.regtest/btc.conf`), and Compose mounts that file by setting `BITCOIN_CONF_HOST_FILE`. The example `BITCOIN_RPC_PASSWORD` matches the `rpcauth` line in that example conf. The package-root conf stays where the quickstart put it, and `npm run up` keeps mounting that file. The next `up:regtest` copies the examples again, so an edit under `.regtest/` is replaced.

`npm run up` publishes the same host ports as the first of these stacks, including 1031. Run one of them at a time. `npm run down` stops the `npm run up` stack. `npm run down:regtest` with no chain names stops every stack `up:regtest` has started and not yet stopped, including a list from an earlier run. That list is `.regtest/stacks`, and the host ports those stacks published are `.regtest/hosts`. Pass chain names to stop only those. A later `up:regtest` does not stop the previous stacks, and it does not reuse the host ports recorded for them, so both sets can stay up. Starting one of those chains again publishes the same recorded host ports. Those ports stay taken for the whole command, so a chain ordered earlier cannot bind them while that stack is still up. `down:regtest` stops them. When nothing has been recorded, a bare `down:regtest` uses `BCN_REGTEST_CHAINS` if it is set, and otherwise LTC and BTC.

Pass the published node URLs as `remoteChains` on the computer that evaluates the contract. See [Cross-chain reads](../Lib/Contract/cross-chain.md).

### Adding a chain

Network params, fees, and parse/index hooks live in [NakamotoJS](../NakamotoJs/index.md). After that config exists, add a node example under `chain-setup/<CHAIN>/<network>/` (`.env.example`, daemon conf, Docker image, data dir, ports).

After building NakamotoJS with your changes, copy the environment file and the chain `.conf` file to the Bitcoin Computer Node base folder and try the setup locally:

```sh
cd packages/node
cp chain-setup/<CHAIN>/<network>/.env.example .env
cp chain-setup/<CHAIN>/<network>/<daemon>.conf.example <daemon>.conf
npm run up
```

To fully add a supported chain, open a PR with your changes. The Bitcoin Computer team will review the code and, if approved, the chain will be fully supported in the ecosystem.

### Running a production node

To run the node in production, you need to configure the `.env` file with appropriate settings for your environment. You can copy the example file and modify it as needed.

<font size=1>

```sh
# Move to node folder
cd packages/node
# Copy the .env file from the examples
cp chain-setup/LTC/mainnet/.env.example .env
cp chain-setup/LTC/mainnet/litecoin.conf.example litecoin.conf
```

</font>

The mainnet templates leave the secrets empty, and the node won't start until you set them:

<font size=1>

```sh
# Create RPC credentials. Put the printed rpcauth= line in litecoin.conf
# and the printed password in BITCOIN_RPC_PASSWORD in .env
python3 scripts/rpc-auth.py bcn-admin
# Create a Postgres password for POSTGRES_PASSWORD in .env
openssl rand -base64 32
```

</font>

If you copied an older template, replace its `rpcauth`, `BITCOIN_RPC_PASSWORD` and `POSTGRES_PASSWORD`: those
values were published in this repository. `POSTGRES_PASSWORD` only applies when the database is first created, so
changing `.env` alone isn't enough for an existing database. Change the password inside Postgres first
(`docker compose exec db psql -U bcn -c "ALTER USER bcn WITH PASSWORD '...'"`), then put the same value in `.env`
and restart the node.

Only the Bitcoin Computer Node port (`BCN_PORT`) is meant to be public. `docker-compose.yml` publishes the Postgres,
RPC and ZMQ ports on `127.0.0.1` only. To publish them on another address, set `BCN_PRIVATE_BIND` in the shell or in
`.env`, and restrict access with Docker-aware firewall rules (for example in the `DOCKER-USER` chain): traffic to
Docker's published ports doesn't pass through ordinary `ufw` input rules.

The node's `/rpc` endpoint doesn't require authentication, so the mainnet templates set `BCN_ALLOWED_RPC_METHODS` to
the chain reads and `sendrawtransaction` the library needs. Don't allow wallet methods such as `sendtoaddress` on a
public node: anyone who can reach it could spend from the node's wallet. The regtest and testnet templates allow
`^send` and `^gen` for the faucet and mining, so don't expose a node that uses them unless that's what you intend.

After configuring the `.env` file, you can start the node with the following command:
<font size=1>

```sh
npm run up
```

</font>

#### IMPORTANT: Create indexes after syncing to mainnet

To speed up the syncing process, syncing is carried out without db indexes. After the node has synced, you can create the indexes with the command below.

<font size=1>

```sh
# In the node folder run the following command
npm run create:indexes
```

</font>

### Postgres Database

The node uses a Postgres database to store the synced information required by the Bitcoin Computer protocol. The database is automatically created and managed by the node using a docker container. The full db schema can be found [here](https://github.com/bitcoin-computer/monorepo/blob/main/packages/node/db/db_schema.sql).

Among other tables, the node maintains:

- **`Output` / `Input`** — the spend graph for payments and smart-object revisions
- **`Module`** — deployed module sources (`ept`), storage type (`multisig` or `taproot`), and optional confirmation height/hash (see [modules](./modules.md) and [module](./module.md))

The regtest templates use the following credentials (the mainnet templates leave the password empty, see above):

```shell
POSTGRES_USER='bcn'
POSTGRES_PASSWORD='bcn'
POSTGRES_DB='bcn'
POSTGRES_HOST='db'
POSTGRES_PORT='5432'
```

You can configure these from the `.env` file for production deployments.

### Run the Tests on Regtest

You can run the integration tests with the command below.

<font size=1>

```sh
npm run test
```

</font>

On Litecoin regtest, the halving period is set to infinity. This makes it possible to run a large number of tests without having to restart the node.

### Fund a Wallet

In regtest mode, you can fund a wallet with the following commands.

<font size=1>

```sh
# Fund Litecoin regtest wallet
npm run fund ltc <address_1> ... <address_n>

# Fund Bitcoin regtest wallet
npm run fund btc  <address_1> ... <address_n>
```

</font>

### Stop the Node

You can stop the node with the command below. When you restart the process, it will resume from the last block processed.

<font size=1>

```sh
npm run down
```

</font>

### Reset the Node

The command below will reset the database, delete all blockchain data, and stop all docker containers.

<font size=1>

```sh
npm run clean
```

</font>

## Architecture Overview

The Bitcoin Computer Node is a high-performance, multi-process system designed to
efficiently synchronize blockchain data, track mempool activity, and serve real-time
subscriptions.

At a high level, the node consists of:

- **Primary coordinator process**
  - Reads block headers sequentially
  - Detects chain reorganizations (reorgs)
  - Coordinates parallel workers
- **Parallel sync workers**
  - Parse blocks and transactions
  - Insert inputs, outputs, module deploys, and related metadata into Postgres
  - Scale automatically with available CPU cores
- **Live mempool listener**
  - Subscribes to raw transactions via ZeroMQ
  - Indexes mempool outputs, inputs, and module deploys once the chain is sufficiently synchronized
- **API and SSE service**
  - Serves HTTP API requests
  - Streams real-time updates via Server-Sent Events (SSE)
- **Background maintenance tasks**
  - Periodic cleanup of stale unconfirmed (mempool) data, including unconfirmed module rows (see [clean-mempool](./clean-mempool.md) for more details)

The architecture is designed for robustness, scalability, and real-time responsiveness.

## Advanced configuration

You can configure several options by editing the `.env` file. See the [example](https://github.com/bitcoin-computer/monorepo/blob/main/packages/node/chain-setup/LTC/regtest/.env.example) for details.

[`get-txos`](./get-txos.md) and [`modules`](./modules.md) return every match when `limit` is omitted. Set `BCN_MAX_QUERY_LIMIT` to require a `limit` no larger than that value. `Computer.getTXOs` (and `getUTXOs`, `getOTXOs`, `getOUTXOs`) and `getModules`, including in-contract `getTXOs`, make one request for that window or, when `limit` is omitted, the whole set. The outer call fails and does not return a partial list. The same failure invalidates an in-contract transition. See [Query limit](./operations.md#query-limit).

<font size=1>

```bash
# Chain: BTC, LTC, DOGE or PEPE
BCN_CHAIN='LTC'
# Network: mainnet, testnet, or regtest
BCN_NETWORK='regtest'

# Postgres Connection Credentials
POSTGRES_USER='bcn'
POSTGRES_PASSWORD='bcn'
POSTGRES_DB='bcn'
POSTGRES_HOST='db'
POSTGRES_PORT='5432'
POSTGRES_MAX_CONNECTIONS='20'
POSTGRES_IDLE_TIMEOUT_MILLIS='3000'

# Bitcoin Node Settings
BITCOIN_IMAGE='litecoinproject/litecoin-core:0.21'
BITCOIN_DATA_DIR='/home/litecoin/.litecoin'
BITCOIN_CONF_FILE='litecoin.conf'

# Node Settings
# RPC Client Credentials
BITCOIN_RPC_USER='bcn-admin'
BITCOIN_RPC_PASSWORD='kH4nU5Okm6-uyC0_mA5ztVNacJqZbYd_KGLl6mx722A='
BITCOIN_RPC_HOST='node'
BITCOIN_RPC_PORT='19332'
BITCOIN_P2P_PORT='19444'
BITCOIN_RPC_PROTOCOL='http'

# Default wallet name
BITCOIN_DEFAULT_WALLET='defaultwallet'

# Bitcoin Computer Node (BCN) Settings
# Port for Bitcoin Computer Node
BCN_PORT='1031'

# Enable to launch with fixed number of parallel workers
# BCN_NUM_WORKERS='6'

BCN_ZMQ_URL='tcp://node:28332'
BCN_ZMQ_PORT='28332'
# Height of the block at which the zmq connection should start
BCN_ZMQ_ACTIVATION_HEIGHT=1

# Url of the Bitcoin Computer Node, defaults to localhost
BCN_URL='http://127.0.0.1:1031'

# Allowed RPC Methods
BCN_ALLOWED_RPC_METHODS='^get|^gen|^send|^lis|estimatesmartfee'

# Setup the environment to 'prod' (no console logs) or 'dev'
BCN_ENV='dev'

# Winston Logger Settings
# Log levels
# 0: Error logs only
# 1: Error and warning logs
# 2: Error, warning and info logs
# 3: Error, warning, info and http logs
# 4: Error, warning, info, http and debug logs
BCN_LOG_LEVEL='2'
# Maximum number of logs to keep. If not set, no logs will be removed. This can be
# a number of files or number of days. If using days, add 'd' as the suffix.
BCN_LOG_MAX_FILES='14d'
# Maximum log file size. You can use 'k' for KB, 'm' for MB, and 'g' for GB. Once
# the size of the log file exceeds the specified size, the log is rotated. If no
# size is specified the log is not rotated.
BCN_LOG_MAX_SIZE='20m'
# A boolean to define whether or not to gzip archived log files.
BCN_LOG_ZIP='false'

# Show logs at db service
BCN_SHOW_DB_LOGS='false'

# Rate Limiting Settings
BCN_RATE_LIMIT_ENABLED='false'
BCN_RATE_LIMIT_WINDOW='900000'
BCN_RATE_LIMIT_MAX='300'
BCN_RATE_LIMIT_STANDARD_HEADERS='true'
BCN_RATE_LIMIT_LEGACY_HEADERS='false'

# Optional cap for get-txos and modules. Unset or blank: an omitted limit is every
# match, and any explicit limit is accepted. Set to a non-negative integer: those
# routes must send limit, and limit must be no larger than this value.
# BCN_MAX_QUERY_LIMIT=

# Comma separated list of banned countries, encoded as ISO-3166 alpha2 country.
# codes (see https://www.geonames.org/countries/)
BCN_BANNED_COUNTRIES=

# Default value for protocol in the _url parameter. Set to https if behind a load balancer.
BCN_OFFCHAIN_PROTOCOL=

# Output columns for which streamTXOs function should emit events (and their combinations)
BCN_STREAM_KEYS='satoshis,asm,expHash,mod,publicKey'

# Mempool Cleanup Settings
BCN_MEMPOOL_CLEANUP_INTERVAL_MS='900000' # 15 minutes
BCN_MEMPOOL_CLEANUP_ENDPOINT_ENABLED='false' # recommended to be disabled in .env mainnet configuration
BCN_MEMPOOL_STALE_GRACE_HOURS='2' # Number of hours after which a mempool transaction is considered stale and can be removed
```

</font>

## How to Connect to the Database Directly

You can connect to the Postgres database to inspect synced data. To connect, obtain the docker container ID of the database with the command below.
<font size=1>

```sh
docker ps
```

</font>
Then use the container ID to run the psql client inside the database container.
<font size=1>

```sh
docker exec -it <container_id> psql -h localhost -p 5432 -U bcn bcn
```

</font>

See the [DB schema](https://github.com/bitcoin-computer/monorepo/blob/main/packages/node/db/db_schema.sql) for an overview of tables and relations.

## Client Side Library

The [Bitcoin Computer Library](https://github.com/bitcoin-computer/monorepo/tree/main/packages/lib#readme) can connect to a Bitcoin Computer Node to provides access to its functionality.

<font size=1>

```js
// Import client side library
import { Computer } from '@bitcoin-computer/lib'

// Configuration to connect to node on localhost
const conf = {
  chain: 'LTC',
  network: 'regtest',
  url: 'http://localhost:1031',
}

// Create instance of client side library
const computer = new Computer(conf)
const address = computer.getAddress()

// Fund client side library
const { txId } = await computer.faucet(1e4)

// Return the balance
expect((await computer.getBalance(address)).balance).eq(BigInt(1e4))

// Return the transactions
expect(await computer.listTxs(address)).deep.eq({
  sentTxs: [],
  receivedTxs: [
    {
      txId,
      inputsSatoshis: 0n,
      outputsSatoshis: 10_000n,
      satoshis: 10_000n,
    },
  ],
})
```

</font>

If you do not specify a `url` property it will default to the url below. The node at that url runs Litecoin on regtest network mode and uses the latest version of the Bitcoin Computer Node software.

```
https://rltc.node.bitcoincomputer.io
```

## Api

The Bitcoin Computer Node exposes an API that can be used to interact with the node.
The variables `CHAIN` and `NETWORK` are used to define the chain and network that the node is running on.

#### Wallet

{.compact}

| Method                                    | Description                                              |
| ----------------------------------------- | -------------------------------------------------------- |
| [balance](./balance.md)                   | Get the balance of a wallet.                             |
| [list-txs](./list-txs.md)                 | List sent and received transactions for a given address. |
| [sent-outputs](./sent-outputs.md)         | List sent outputs of a wallet.                           |
| [received-outputs](./received-outputs.md) | List received outputs of a wallet.                       |

#### Transactions

{.compact}

| Method                      | Description                                         |
| --------------------------- | --------------------------------------------------- |
| [ancestors](./ancestors.md) | Get the ancestors of a transaction.                 |
| [bulk](./bulk.md)           | Get raw transactions for a list of transaction ids. |
| [hex](./hex.md)             | Get a transaction in hex format.                    |
| [json](./json.md)           | Get a transaction in json format.                   |
| [post](./post.md)           | Post a transaction to the Bitcoin network.          |

#### Blockchain

{.compact}

| Method                              | Description                                           |
| ----------------------------------- | ----------------------------------------------------- |
| [rpc](./rpc.md)                     | Call a Bitcoin RPC method.                            |
| [clean-mempool](./clean-mempool.md) | Remove stale unconfirmed mempool entries from the DB. |

#### Query revisions

{.compact}

| Method                                        | Description                                                                                        |
| --------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [get-txos](./get-txos.md)                     | Get all the transaction outputs based on specific query parameters.                                |
| [latest](./latest.md)                         | Get the latest revision of a smart contract.                                                       |
| [next](./next.md)                             | Get the next revision of a given revision.                                                         |
| [non-standard-utxos](./non-standard-utxos.md) | Query revisions by module specifier, public key, limit, order, offset and list of transaction ids. |
| [prev](./prev.md)                             | Get the previous revision of a given revision.                                                     |
| [revToId](./revtoid.md)                       | Given a revision, get the id of the smart contract.                                                |
| [subscribe](./subscribe.md)                   | Subscribe to new revisions matching specific query parameters.                                     |

#### Modules

Module deploys store JavaScript (ES) source on chain. The node indexes them separately from smart-object transitions so clients can list and fetch sources by specifier. See also client-side [`deploy`](../Lib/Computer/deploy.md) and [`load`](../Lib/Computer/load.md).

{.compact}

| Method                  | Description                                                    |
| ----------------------- | -------------------------------------------------------------- |
| [modules](./modules.md) | List indexed module deploys (specifiers or full rows).         |
| [module](./module.md)   | Get one indexed module by specifier, including source (`ept`). |

#### Operations

{.compact}
| Page | Description |
|-------------------------------------|----------------------------------------------------|
| [operations](./operations.md) | Auth, empty-result troubleshooting, Module schema upgrade, version match, ops FAQ. |

<!--  ### Configure Parallelism

By default the synchronization runs in parallel and uses all cores of your machine. You can use the `-cpus` flag to limit the number of cores used.

<font size=1>

```shell
npm run up -- -t -cpus 16
```

</font>

## Estimated Server Costs

The following table shows the times and costs for syncing to a Litecoin node on testnet on [AWS EC2](https://aws.amazon.com/ec2/pricing/on-demand/). All experiments were run in spring 2022 using 50GB SSD storage.

| CPUs | RAM  | Sync Time | Monthly Costs |
| ---- | ---- | --------- | ------------- |
| 2    | 8GB  | 28h       | $65           |
| 4    | 16GB | 10h 30m   | $110          |
| 8    | 32GB | 7h 15m    | $240          |
| 16   | 32GB | 4h 45m    | $440          |
 -->

## Version compatibility

If you run your own node, use the **same release line** of `@bitcoin-computer/lib` and the Bitcoin Computer Node (same major and minor, e.g. both `0.27.x`).

Mismatched versions often show up as missing module routes, schema errors, empty indexes after upgrade, or client failures to `load` deploys. Details, schema upgrade steps, and auth/empty-result troubleshooting are in [Operate & Troubleshoot](./operations.md). Protocol wire-format notes are in the [changelog](../changelog.md).
