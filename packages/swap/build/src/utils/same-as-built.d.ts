import type { Transaction } from '@bitcoin-computer/lib';
export declare function assertSameAsBuilt(tx: Transaction, expected: Transaction, opts?: {
    otherPartyInputs?: number[];
    funded?: boolean;
    ownerScripts?: boolean;
    builderOutputs?: number[];
}): void;
