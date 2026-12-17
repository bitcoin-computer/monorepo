---
order: -37
icon: credit-card
---

# Fees

## Miner Fees

Miner fees are paid to the miners as usual. You can configure the `satsPerByte` parameter of the `Computer` constructor to adjust the fee level.

## BCDB's Fee

Bitcoin Computer transactions that store metadata on chain include small data outputs. The user's software adds these outputs to the transaction, and software published by BCDB Inc. includes a public key controlled by BCDB Inc. in each of them. Each data output holds up to 62 bytes of on-chain metadata and carries the host chain's minimum relay amount, which is funded by the user. That amount is BCDB's fee for the software.

BCDB's fee depends only on the size of the transaction's on-chain metadata: the software uses one data output per 62 bytes of on-chain metadata, plus the descriptor output described below. The rate is the same for every user.

### Schedule

The table below shows BCDB's fee for one data output on each supported chain.

| Chain | BCDB's Fee per Data Output |
| ----- | -------------------------- |
| BTC   | 786 satoshis               |
| LTC   | 7,860 litoshis             |
| DOGE  | 0.01 DOGE                  |
| PEPE  | 0.01 PEPE                  |

The total of BCDB's fee for a transaction is the number of its data outputs, including the descriptor output described below, multiplied by the per-output amount of the chain. On BTC and LTC, the amount of a data output depends on the size of its script. The table shows the amount for a full data output; an output whose script holds only one piece of metadata instead of two carries 684 satoshis on BTC or 6,840 litoshis on LTC. On DOGE and PEPE the amount is a flat 0.01 per output.

BCDB changes the schedule only by publishing a new schedule and software release at least 30 days in advance.

### Descriptor Output

After the data outputs that hold the metadata, the encoder adds one or more descriptor outputs. A descriptor output records where the metadata outputs are in the transaction. It is a data output of the same kind, carries the same per-output amount, and counts towards BCDB's fee.

### Taproot Exception

Module deployments that use taproot storage (`moduleStorageType: 'taproot'`) have no data outputs and therefore carry none of BCDB's fee.

### Spending the Data Outputs

Each data output includes a public key controlled by BCDB Inc. among its signers, so it can be spent only by BCDB. BCDB can consolidate these outputs.

### Reducing On-Chain Metadata

To reduce the on-chain metadata of your transactions, and with it BCDB's fee, the following options are available where suitable:

- **Taproot modules**: Using `moduleStorageType: 'taproot'` (the default where available) means the module deployment transactions have no data outputs.
- **Module system**: Deploy large code or expressions once as a module. Later expression transactions can reference the module and contain very little metadata.
- **`_url` (with or without `_readers`)**: Only a small pointer or hash is stored on chain, so the on-chain metadata stays small regardless of the size of the expression. Your server holds the full data.

The amount of metadata written on chain depends on how you configure storage for each object with the `_url` and `_readers` properties:

- **Neither `_url` nor `_readers`**: The expression and full metadata are stored unencrypted in the transaction's metadata outputs.
- **Only `_readers`**: The expression and metadata are stored encrypted in the transaction's metadata outputs.
- **Only `_url`**: Only a small pointer or hash is stored on chain. The full metadata lives on your server.
- **Both `_url` and `_readers`**: The metadata is stored encrypted on your server; only a pointer goes on chain.

**Verification**: You can parse the transactions produced by the software with open-source tools such as bitcoin-js-lib to confirm the exact outputs, amounts, scripts, and keys.

### Licence Terms

For the licence terms and your compliance responsibilities, see the [Legal Notice](./legal.md).

Last updated: 2026-12-16

See also: [Legal Notice](./legal.md) and [Tx Format](./format.md).
