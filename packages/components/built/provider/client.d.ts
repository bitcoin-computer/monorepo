import { type ProviderMethod } from './protocol';
export type WalletClientOptions = {
    walletOrigin: string;
};
/**
 * App-side provider. The iframe is the wallet origin. Closing it rejects
 * every open request, so a closed drawer does not count as a signature.
 */
export declare class WalletClient {
    readonly walletOrigin: string;
    private iframe;
    private opened;
    private readonly queue;
    private readonly pending;
    constructor(options: WalletClientOptions);
    attach(iframe: HTMLIFrameElement): void;
    drawerUrl(): string;
    handleMessage: (event: MessageEvent) => void;
    request(method: ProviderMethod, params?: unknown): Promise<unknown>;
    /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
    close(): void;
    private enqueue;
    private flush;
}
