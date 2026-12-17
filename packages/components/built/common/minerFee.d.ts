import { type ReactNode } from 'react';
/** The computer methods the miner-fee field uses. */
export type MinerFeeComputer = {
    rpc(method: string, params: string): Promise<unknown>;
    setFee(fee: number): void;
};
/** A typed rate is a plain positive decimal of at most 10000 satoshis per byte. */
export declare function readMinerFee(value: string): number | null;
/**
 * Asks the connected node for its fee estimate (estimatesmartfee, 6 blocks) and returns it in
 * satoshis per byte, rounded up. Returns null when the node has no estimate or cannot be asked.
 * The node is the one the computer is configured with (its URL comes from the app config).
 */
export declare function estimateMinerFee(computer: Pick<MinerFeeComputer, 'rpc'>): Promise<number | null>;
export type MinerFeeSource = 'loading' | 'estimate' | 'edited' | 'missing';
/** Loads the connected node's fee estimate once and holds the miner fee the user sees. */
export declare function MinerFeeProvider({ children }: {
    children: ReactNode;
}): import("react").JSX.Element;
/**
 * Call right before building a transaction. Sets the computer's fee to the miner-fee field and
 * returns true. Returns false when the field has no valid rate, so the caller does not build.
 * Without a MinerFeeProvider (other apps) it returns true and leaves the fee unchanged.
 */
export declare function useApplyMinerFee(): (computer: Pick<MinerFeeComputer, 'setFee'>) => boolean;
/** True when a transaction may be built: always outside a MinerFeeProvider. */
export declare function useMinerFeeReady(): boolean;
export declare const MINER_FEE_REQUIRED = "Enter a miner fee before building the transaction.";
/** Editable miner-fee field (satoshis per byte) with a note on where the value comes from. */
export declare function MinerFeeField({ className }: {
    className?: string;
}): import("react").JSX.Element | null;
