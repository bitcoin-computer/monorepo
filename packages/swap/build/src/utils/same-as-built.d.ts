import type { Transaction as TransactionType } from '@bitcoin-computer/lib';
export declare function assertSameAsBuilt(tx: TransactionType, expected: TransactionType, opts?: {
    otherPartyInputs?: number[];
    otherPartyOutputs?: number[];
    builderOutputs?: number[];
    funded?: boolean;
}): void;
