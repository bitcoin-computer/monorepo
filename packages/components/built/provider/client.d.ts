import { type StoredConnection } from './connection';
import { type ProviderMethod } from './protocol';
export type WalletClientOptions = {
    walletOrigin: string;
};
/**
 * App-side provider. The iframe stays on the wallet origin for the life of the page.
 * cancel() rejects every open request and tells the drawer to drop its card, so a
 * closed drawer does not count as a signature. close() also drops the iframe.
 */
export declare class WalletClient {
    readonly walletOrigin: string;
    onAccount: ((account: StoredConnection | null) => void) | null;
    private iframe;
    private opened;
    private readonly queue;
    private readonly pending;
    constructor(options: WalletClientOptions);
    attach(iframe: HTMLIFrameElement): void;
    drawerUrl(): string;
    handleMessage: (event: MessageEvent) => void;
    request(method: ProviderMethod, params?: unknown): Promise<unknown>;
    /**
     * Hide path. Rejects open requests and tells the still-mounted drawer to drop
     * its card. The iframe and a ready session stay attached.
     */
    cancel(): void;
    /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
    close(): void;
    private rejectPending;
    /** Fire-and-forget. A close that the drawer has not loaded yet has nothing to cancel. */
    private post;
    private enqueue;
    private flush;
}
