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

On a fresh data directory, Docker Desktop can fail to mount the chain configuration. `npm run up` and `npm run up:regtest` prepare an empty mount target in the selected chain data directory if it is missing. Compose still mounts your selected configuration over it. Existing regular files are preserved. On Linux, the coin daemon may restrict access to the data directory after startup. If your user cannot traverse that directory on a subsequent start, the helper warns and leaves the nested config mount to Docker. It never changes ownership or permissions.

If you start Compose directly, first run `node scripts/prepare-chain-mount.mjs` from this package with the same project and environment options as Compose, for example `node scripts/prepare-chain-mount.mjs --env-file .env`. Repeat this after removing the chain data directory.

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

### Upgrade an existing UTXO index

A new database already has the live-output filter and the index on
`Input.outputSpent`. Restarting PostgreSQL leaves existing views unchanged.
With the old view, balances can count outputs of evicted transactions during
the cleanup grace period.

Use [001-live-utxos.sql](db/migrations/001-live-utxos.sql) on PostgreSQL 15
databases created with the split API/writer schema from #624 or the earlier
#628 builds. Older databases still require the fresh index described in #624.
Keep the original volume and a verified backup until the upgrade is accepted.

1. Schedule downtime. Creating the index can block reads and writes. Allow
   space for the index, temporary files and WAL. The five-second timeout
   limits lock acquisition, not the duration of the index build.
2. From the deployed node directory, use the same Docker context, Compose
   project, files and environment as the running stack. The examples below
   assume the default Compose invocation. Check the project, chain, network,
   mounted volume and target database before proceeding. Disable the optional
   sync startup hook during maintenance. Stop the API, sync and other clients
   while leaving the database running.
3. Back up the stopped application's database using your normal procedure.
   Verify the backup can be restored. Run the migration as the database owner
   from the matching release checkout.

```sh
docker compose ps -a
docker compose stop bcn sync
docker compose exec -T db sh -ec 'psql -X -h /var/run/postgresql -p "${POSTGRES_PORT:-5432}" -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "\\conninfo"'
```

After confirming the database identity and backup, run this command once.

```sh
docker compose exec -T db sh -ec 'psql -X -h /var/run/postgresql -p "${POSTGRES_PORT:-5432}" -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
  < db/migrations/001-live-utxos.sql
```

The migration checks the old view, replaces it in place if needed, verifies
the index and commits both changes together. It is safe to rerun on the same
supported schema. An error before commit rolls back both changes. If the
outcome is uncertain, inspect the database and rerun the migration before
starting clients. Investigate a rejected view or index without dropping it.

After success, recreate the API and sync services using the matching image
and Compose configuration. Check the balances, API health and worker cursors,
then restore the previous startup policy. For a rollback after commit, stop
clients and restore the verified backup and matching previous application
version together. Never run `npm run clean` as part of this procedure.

## Running the synchronization service

Use a matching node image with both `dist/bcn.supervise.mjs` and
`dist/bcn.sync.es.mjs` and the matching database schema. Upgrade the image
and Compose file together. Run one supervisor per database, with a fixed
worker count. Compose supplies an init process. With another runtime use
the equivalent of `docker run --init`, run `node dist/bcn.supervise.mjs`
directly in the node package, and allow 15 seconds to stop.

The supervisor replaces the process group on recoverable failures after
confirming the old group is gone. Init reaps orphaned workers. Monitor
`sync` container exits, `halt` events and the writer's `progress` (target,
lag and worker cursors). API readiness alone cannot establish writer health.
Investigate exit 78 before restarting. Check database identity, access,
schema, ownership and repeated crashes. Never force another owner off its lock.

Leave `BCN_SHOW_DB_LOGS=false` for normal operation. In a matching build,
`true` enables verbose SQL in the API only. The writer ignores it and warns
once per supervisor start. Restrict access to API logs because queries and
values may be sensitive. Recreate affected services after changing their
environment. A container start reuses its original settings.

### Automatic startup on Linux with systemd

Compose uses `restart: "no"` for sync. Both `always` and `unless-stopped`
would relaunch the supervisor after exit 78, resetting its five-crash
budget. `on-failure` also retries permanent errors and does not provide
daemon-start recovery.

For a rootful local Docker Engine managed by `docker.service`, install the
optional hook from this directory. Use the exact project name shown by
`docker compose ls` for an existing, tested deployment with one sync service.
Docker must start at boot. Verify the database and chain services also
start automatically. Keep the project name unique on the host.

```sh
project=node  # replace with your deployed Compose project
sudo install -D -m 0755 scripts/bcn-sync-start.sh /usr/local/libexec/bcn-sync-start
sudo install -m 0644 scripts/bcn-sync-start@.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable "bcn-sync-start@$project.service"
```

At each Docker service start, including after reboot, systemd runs the
hook once. It looks up the current container by project and service, leaves
a running instance alone and starts an existing one after a clean stop
or a typical interruption (0, 137, 143 or 255). It refuses exit 78, other
unexpected states, missing or multiple containers and different restart
policies. It never builds, pulls, creates or replaces a container. Docker
start does not replay Compose dependency checks. Temporary database and
chain outages use the writer's retry handling. A successful hook means
the start request succeeded or the container was already running. Check
writer progress separately.

**Planned shutdown.** A manual stop stays stopped while Docker runs.
Docker cannot distinguish a clean maintenance stop from a clean daemon
shutdown by exit code. To keep sync off across Docker starts, disable the
hook **before** stopping it. Use your deployment's usual Compose files and
environment for these commands.

```sh
sudo systemctl disable --now "bcn-sync-start@$project.service"
docker compose -p "$project" stop sync
```

After maintenance use `docker compose -p "$project" start sync` and enable
the hook again. After a halt or loss of the supervisor, inspect
`docker compose -p "$project" ps -a sync`, service logs and
`journalctl -u "bcn-sync-start@$project.service"`. Correct the cause before
an explicit start or recreation. A removed container stays absent until you
bring the stack up again. Disable the hook before retiring a project.
Other hosts need an equivalent one-time Docker startup task or manual start.

## Getting Help

If you have any questions, please let us know on <a href="https://t.me/thebitcoincomputer" target="_blank">Telegram</a>, <a href="https://twitter.com/TheBitcoinToken" target="_blank">Twitter</a>, or by email clemens@bitcoincomputer.io.

## Development Status

See [here](https://github.com/bitcoin-computer/monorepo/tree/main/packages/lib#development-status).

## License

This software is licensed under the MIT License. See the [LICENSE.md](./LICENSE.md) file.

This software includes patented technology (U.S. Patent Nos. 11,188,911 and 11,694,197 and related family members). The patented technology is currently available under free open terms for all uses. BCDB Inc. reserves the right to introduce paid commercial licensing terms in the future. Transactions created before 2026-06-15 are grandfathered. See [LEGAL.md](./LEGAL.md) for details.
