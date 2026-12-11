# @bitcoin-computer/sdn-screen

Screen Litecoin and other addresses against the official OFAC Specially Designated Nationals list. The default path needs no API key and no vendor contract.

The authoritative file is:

```
https://www.treasury.gov/ofac/downloads/sanctions/1.0/sdn_advanced.xml
```

Refresh runs the MIT parser vendored from [0xB10C/ofac-sanctioned-digital-currency-addresses](https://github.com/0xB10C/ofac-sanctioned-digital-currency-addresses) (`vendor/ofac-sanctioned-digital-currency-addresses`, commit `876b181f53f8402ff89af462971ed093f3b471d8`). A pre-built list from that project's `lists` branch is not the source of truth.

This package is MIT, the same license as the parser. Copy the folder or depend on `@bitcoin-computer/sdn-screen`.

## Check an address

```ts
import { assertNotListed, isListed } from '@bitcoin-computer/sdn-screen'

if (isListed(address, 'LTC')) {
  // refuse the send, broadcast, or fee collection
}
assertNotListed(address, 'LTC')
```

`isListed(address, chain)` returns `true` when the address is on the loaded list. It throws when the list is missing, empty, older than the configured max age, dated more than 5 minutes in the future, or the last refresh failed. A refresh time that cannot be read is refused with its own message. Callers must treat a throw as a refusal. That is fail-closed: the send, broadcast, or collect does not continue.

Matching compares output scripts, not only the address text. An older Litecoin `3…` address and the current `M…` form of the same script match. Uppercase and lowercase segwit match. `0x` addresses are compared in lowercase.

The node, `collect.ts`, and the wallet call this only when their network is `mainnet` (`BCN_NETWORK`, `NETWORK`, or `computer.getNetwork()`). Regtest and testnet skip the check, so they need no list and do not fail closed. There is no separate switch.

OFAC labels Bitcoin as `XBT`. `isListed(address, 'BTC')` reads the `XBT` set. Other chain codes are matched as written (`LTC`, `ETH`, …). Chains the file does not mention are not listed, once a fresh successful list is loaded.

Litecoin is required. The parser also extracts XBT, ETH, XMR, ZEC, DASH, BTG, ETC, BSV, BCH, XVG, USDT, XRP, ARB, BSC, USDC, TRX, and SOL when those feature types are present.

## Refresh

Python 3 is required on the machine that refreshes. Tests and `isListed` do not download anything.

Build once. Refresh does not delete `dist`.

```bash
cd monorepo/packages/sdn-screen
npm run build
SDN_LIST_PATH=../node/sdn/sdn-list.json npm run refresh
```

`npm run refresh` is `node dist/src/refresh.js`. It downloads the official XML, runs the vendored parser, and writes `SDN_LIST_PATH` (default `data/sdn-list.json`, which is also outside `dist`). The file stores:

- `sourceUrl` — the Treasury URL above
- `publishDate` — `DateOfIssue` from the XML (`YYYY-MM-DD`)
- `sha256` — SHA-256 of the XML bytes
- `refreshedAt` — when this refresh finished
- `maxAgeMs` — age limit recorded for readers, including the browser
- `ok` — `false` after a failed fetch or parse
- `chains` — address lists keyed by OFAC ticker

A failed refresh sets `ok` to `false` and keeps the previous sets for inspection. Screening still refuses until a later refresh succeeds.

To parse a file you already have (no network):

```bash
node dist/src/refresh.js --xml /path/to/sdn_advanced.xml
```

### Environment

| Variable | Default | Role |
| --- | --- | --- |
| `SDN_LIST_PATH` | `data/sdn-list.json` inside this package | Where refresh writes and where Node reads |
| `SDN_MAX_AGE_MS` | `172800000` (48 hours) | Node refuses an older list. Also stored on the file at refresh time |

Point the node, `collect`, and this package at the same `SDN_LIST_PATH`.

### Daily cron

```cron
0 6 * * * cd /opt/bitcoin-computer/monorepo/packages/sdn-screen && SDN_LIST_PATH=/opt/bitcoin-computer/monorepo/packages/node/sdn/sdn-list.json /usr/bin/node dist/src/refresh.js >> /var/log/sdn-refresh.log 2>&1
```

That path is outside `dist`. Replacing the file is the update. No package rebuild and no image rebuild.

Compose mounts `packages/node/sdn` (or `SDN_LIST_DIR`) at `/var/lib/bcn` and sets `SDN_LIST_PATH=/var/lib/bcn/sdn-list.json` on the `bcn` service. The node reads that file on each mainnet broadcast. `collect.ts` on the host needs the same file: `SDN_LIST_PATH=/opt/bitcoin-computer/monorepo/packages/node/sdn/sdn-list.json`.

The wallet dev server, `vite preview`, and `serve` (the production server, including Compose) serve that same file at `/sdn-list.json`. They do not copy it into `wallet/dist`. Set `SDN_LIST_FILE` when the file lives somewhere else. `VITE_SDN_LIST_URL` can point the built wallet at a list on another origin. That origin has to be in the wallet's `CONNECT_SRC`, or the content security policy blocks the fetch.

A list older than 48 hours, dated in the future, empty, or marked failed, stops mainnet broadcasts and fee collection. Regtest and testnet do not read it.

### GitHub Actions example

Run this from the monorepo root. This job is not the test workflow. Unit tests use XML fixtures and do not contact Treasury.

```yaml
name: Refresh OFAC SDN list
on:
  schedule:
    - cron: '0 6 * * *'
  workflow_dispatch:
jobs:
  refresh:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - uses: actions/setup-python@v5
        with:
          python-version: '3.12'
      - run: npm ci
      - run: npm run build -w @bitcoin-computer/sdn-screen
      - run: node packages/sdn-screen/dist/src/refresh.js
        env:
          SDN_LIST_PATH: sdn-list.json
      - uses: actions/upload-artifact@v4
        with:
          name: sdn-list
          path: sdn-list.json
```

The artifact is the list file. On the host, put it at `packages/node/sdn/sdn-list.json` as above. On mainnet the wallet loads `/sdn-list.json` before it unlocks and before it sends. If the file is missing, empty, stale, dated in the future, or marked failed, the wallet stops. Regtest and testnet do not load it.

## Where it is called

Mainnet only. Regtest and testnet do not call the package.

- Node `POST /tx/post` and an allowlisted `sendrawtransaction` refuse a transaction whose output pays a listed address, and refuse every broadcast when the list cannot be used. That includes a transaction whose only outputs are bare multisig or P2PK.
- `packages/payment/src/collect.ts` checks the fee-collection address before it builds or broadcasts, when `NETWORK` is `mainnet`.
- The wallet checks its own address when it unlocks, and checks the recipient before it sends, when `computer.getNetwork()` is `mainnet`. A listed wallet address is blocked.

Bare multisig and P2PK outputs are screened by the P2PKH script of each public key, and by the P2WPKH and P2SH-P2WPKH scripts of each compressed key. An uncompressed key is checked as P2PKH only. A multisig entry that is not a key is skipped, and the other keys are still screened. The node turns the loaded list into a set of output scripts once and looks each script up in that set. OP_RETURN outputs have no payment address and are left as they are. A standard output to a listed address is rejected.
