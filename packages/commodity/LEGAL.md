MIT License, Copyright (c) 2025-2026 BCDB Inc. See [LICENSE.md](./LICENSE.md). Security contact: clemens@bitcoincomputer.io or https://github.com/bitcoin-computer/monorepo/security. This software is not an offer of securities.

# Legal Notice

**Summary**: This software is free to use and modify under the [MIT License](./LICENSE.md) for its source code. The patented technology is currently available for use under open terms at no additional charge. Bitcoin Computer transactions created with software published by BCDB Inc. include small data outputs that carry BCDB's fee for the software (module deployments that use taproot storage have none), as described under Patent and Payment Notice below. You are responsible for complying with all applicable laws and bear full liability for your use of the software. This software is a technical tool enabling users to write expressions, metadata, and objects directly into transactions on public blockchains; BCDB Inc. provides no custody, platform service, or financial services of any kind.

## Patent and Payment Notice

This software includes technology protected by U.S. Patent Nos. 11,188,911 and 11,694,197 (and related family members). These patents cover a protocol and method for implementing object-oriented smart contracts on UTXO-based blockchains by storing expressions and computation history in transactions and associating evaluated values with outputs.

Bitcoin Computer software published by BCDB Inc. lets users create Bitcoin Computer transactions. The protocol stores each transaction's metadata in small data outputs, which the user's software adds to the transaction (module deployments that use taproot storage have none). Each data output carries the host chain's minimum relay amount, is funded by the user, and can be spent only by BCDB. That amount is BCDB's fee for the software. The number of data outputs depends only on the size of the transaction's metadata, and the rate is the same for every user. The current schedule is on the [Fees Page](https://github.com/bitcoin-computer/monorepo/blob/staging/packages/docs/fees.md); BCDB changes it only by publishing a new schedule and software release at least 30 days in advance. BCDB's U.S. Patents 11,188,911 and 11,694,197 are licensed under the open terms in [LEGAL.md](https://github.com/bitcoin-computer/monorepo/blob/staging/LEGAL.md), currently at no charge. BCDB may change those terms, including by introducing paid commercial licensing or licence conditions. A change applies only to transactions created after it takes effect, at least 90 days after notice. BCDB's node indexes every valid Bitcoin Computer transaction, whether or not it carries the fee.

You may modify the software freely under the MIT License, but any use of the patented functionality, including in modified versions, requires compliance with the current open terms or obtaining an alternative license. For alternative licensing options, please contact clemens@bitcoincomputer.io.

You may use the software for free for testing purposes on testnet and regtest, as these environments use test coins with no real value. However, any use on mainnet or other production environments requires compliance with the terms outlined in this notice and the Fees documentation.

## Licensing

The patented technology (U.S. Patent Nos. 11,188,911 and 11,694,197 and related family members) is currently licensed under open terms, at no charge, for all uses, including open-source, personal, small-scale, and commercial use. BCDB may change those terms, including by introducing paid commercial licensing or licence conditions. A change applies only to transactions created after it takes effect, at least 90 days after notice. If/when paid commercial terms are introduced, transactions, objects, and expressions created before 2026-06-15 will continue to use the prior (free/open) mechanism and terms (grandfathering). For questions or alternative licensing, please contact clemens@bitcoincomputer.io.

## Disclaimer Regarding User Modifications

**BCDB Does Not Endorse or Promote User Software Activity**. We are publishing certain portions of the Software, on an open-source basis, to demonstrate the utility of the Bitcoin Computer. As this Software is open-source, it may be modified and deployed for a wide range of uses that we may not have intended. We do not endorse or promote, and expressly disclaim liability for, any non-BCDB use or modification of the Software.

## Legal and Regulatory Compliance

**Sanctioned Users are Prohibited**. You may not access or use this software if you are (i) a resident of any country with which transactions or dealings are prohibited by governmental sanctions imposed by the U.S., the United Nations, the European Union, the United Kingdom, or any other applicable jurisdiction (collectively, “Sanctions Regimes”); (ii) a person, entity or government prohibited under an applicable Sanctions Regime (“Sanctioned Person”), including the Office of Foreign Assets Control, Specially Designated Nationals and Blocked Persons List; or (iii) prohibited from accessing or using the Software pursuant to the laws, rules, and regulations in the jurisdiction in which you reside or otherwise access and use the Software.

**Users Must Comply with Applicable Law**. You may only access or use the Software in compliance with laws, rules, and regulations in the jurisdiction in which you reside or otherwise access and use the Software, including, as applicable, Sanctions Regimes, anti-money laundering laws and regulations, securities laws and regulations (including U.S. Howey test considerations and the avoidance of common-enterprise or expectation-of-profits characteristics), and the upcoming California Digital Financial Asset Law (DFAL) and related regulatory requirements. This software is a technical development tool and does not constitute a financial service, platform, exchange, custodian, or offer of securities or investment contracts. Users themselves create and write expressions, metadata, and objects directly into transactions on public blockchains; BCDB Inc. does not take custody of user assets, operate a platform, or provide investment advice or opportunities. BCDB's fee for the software and the licence terms are described under Patent and Payment Notice and Licensing above and in the Fees documentation. Use of the software should not be viewed as an investment in BCDB Inc. or the protocol's future success.

Additionally, you are solely responsible for ensuring that your cryptocurrency transactions and on-chain object activity comply with all applicable laws in your jurisdiction, including anti-money laundering (AML), know-your-customer (KYC) where required, tax reporting, securities, and DFAL compliance. You bear full responsibility for any regulatory characterization of your use of this tool or any resulting on-chain objects or transactions.

## Liability Disclaimer and Indemnification

BCDB Inc. provides this software "as is," without any warranties, express or implied, including warranties of merchantability, fitness for a particular purpose, or non-infringement. BCDB Inc. shall not be liable for any direct, indirect, incidental, special, exemplary, or consequential damages resulting from your use or modification of the software.

By using this software, you agree to indemnify, defend, and hold harmless BCDB Inc. and its affiliates from any claims, damages, liabilities, or expenses (including attorneys’ fees and costs) arising from your use or modification of the software, including but not limited to violations of applicable laws or infringement of third-party rights.

## Intellectual Property

The patented technology is protected under U.S. Patent Nos. 11,188,911 and 11,694,197 (and related family members). This patent protection applies in the United States only. If you are outside the US, you should review your local patent laws to understand any additional obligations.

## Contact Information

For questions, alternative licensing options, or further clarification, please contact clemens@bitcoincomputer.io.

Last updated: 2026-12-16
