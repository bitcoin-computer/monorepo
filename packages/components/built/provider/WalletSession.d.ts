import { type ReactNode } from 'react';
import type { AppConfig } from './app-config';
import { type EffectView, type EncodeBuild, type SignPsbtResult } from './protocol';
export type WalletSessionValue = {
    config: AppConfig;
    connected: boolean;
    address?: string;
    publicKey?: string;
    connect: () => Promise<void>;
    disconnect: () => Promise<void>;
    signPsbt: (params: {
        psbt: string;
        signInputs?: number[];
        effect?: EffectView;
        build?: EncodeBuild;
        broadcast?: boolean;
    }) => Promise<SignPsbtResult>;
    /** Sign through the wallet, then broadcast from this app. Revisions come from the signed tx. */
    signAndBroadcast: (txHex: string, effect?: EffectView, build?: EncodeBuild) => Promise<{
        txId: string;
        outRevs: string[];
    }>;
};
export declare function useWalletSession(): WalletSessionValue | null;
export declare function useWalletConnected(): boolean;
export declare function WalletSessionProvider({ config, children, }: {
    config: AppConfig;
    children: ReactNode;
}): import("react").JSX.Element;
