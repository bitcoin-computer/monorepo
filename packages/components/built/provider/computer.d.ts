import { Computer } from '@bitcoin-computer/lib';
import type { AppConfig } from './app-config';
/**
 * A public key with no known secret. It exists so a watch-only Computer
 * does not generate a mnemonic. It is not a user key.
 */
export declare const WATCH_PUBLIC_KEY = "020a6ece486f4e8ccbba59b689bbfb99a8dd6b49db498c6991d6845e002b5ddf8f";
export declare function watchAddress(chain: string, network: string): string;
export declare function watchOnlyComputer(config: AppConfig): Computer;
type DrawerSign = (params: {
    psbt: string;
    signInputs?: number[];
    broadcast?: boolean;
}) => Promise<{
    psbt: string;
}>;
export declare function computerForSession(config: AppConfig, session: {
    connected: boolean;
    address?: string;
    publicKey?: string;
    signPsbt?: DrawerSign;
} | null): Computer;
/** True when this computer holds a private key. Watch-only computers throw. */
export declare function canSignLocally(computer: {
    getPrivateKey(): string;
}): boolean;
export {};
