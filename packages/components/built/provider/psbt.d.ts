import { type Network } from '@bitcoin-computer/nakamotojs';
export declare function initPsbtEcc(): void;
/** Unsigned transaction hex to a base64 PSBT. Previous outputs are added by the wallet. */
export declare function txHexToPsbt(txHex: string, network: Network): string;
export declare function finalizePsbt(psbtBase64: string, network: Network): {
    hex: string;
    txId: string;
};
/** True when the PSBT spends and pays the same outputs as this unsigned transaction. */
export declare function sameUnsignedTransaction(psbtBase64: string, txHex: string, network: Network): boolean;
