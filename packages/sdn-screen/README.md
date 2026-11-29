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

`isListed(address, chain)` returns `true` when the address is on the loaded list. It throws when the list is missing, older than the configured max age, or the last refresh failed. Callers must treat a throw as a refusal. That is fail-closed: the send, broadcast, or collect does not continue.

The node, `collect.ts`, and the wallet call this only when their network is `mainnet` (`BCN_NETWORK`, `NETWORK`, or `computer.getNetwork()`). Regtest and testnet skip the check, so they need no list and do not fail closed. There is no separate switch.

OFAC labels Bitcoin as `XBT`. `isListed(address, 'BTC')` reads the `XBT` set. Other chain codes are matched as written (`LTC`, `ETH`, …). Chains the file does not mention are not listed, once a fresh successful list is loaded.

Litecoin is required. The parser also extracts XBT, ETH, XMR, ZEC, DASH, BTG, ETC, BSV, BCH, XVG, USDT, XRP, ARB, BSC, USDC, TRX, and SOL when those feature types are present.

## Refresh

Python 3 is required on the machine that refreshes. Tests and `isListed` do not download anything.

```bash
cd monorepo/packages/sdn-screen
npm run refresh
```

`npm run refresh` downloads the official XML, runs the vendored parser, and writes `data/sdn-list.json` (or `SDN_LIST_PATH`). The file stores:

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
0 6 * * * cd /opt/bitcoin-computer/monorepo/packages/sdn-screen && SDN_LIST_PATH=/var/lib/bcn/sdn-list.json /usr/bin/npm run refresh >> /var/log/sdn-refresh.log 2>&1
```

Run the node and collect with `SDN_LIST_PATH=/var/lib/bcn/sdn-list.json`. A list older than 48 hours, or a refresh that failed, stops broadcasts and fee collection.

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

Copy `sdn-list.json` onto the mainnet host that runs the node, and into the wallet's static files as `sdn-list.json` (served at `/sdn-list.json`). On mainnet the wallet loads that file before it sends. If the file is missing, stale, or marked failed, the send form stops. Regtest and testnet do not load it.

## Where it is called

Mainnet only. Regtest and testnet do not call the package.

- Node `POST /tx/post` and an allowlisted `sendrawtransaction` refuse a transaction whose output address is listed, and refuse every broadcast when the list cannot be used.
- `packages/payment/src/collect.ts` checks the fee-collection address before it builds or broadcasts, when `NETWORK` is `mainnet`.
- The wallet send form checks the recipient when `computer.getNetwork()` is `mainnet`, then sends only when the check returns.

Non-address outputs (OP_RETURN and contract scripts) have no address to screen and are left as they are. A standard output to a listed address is rejected.
