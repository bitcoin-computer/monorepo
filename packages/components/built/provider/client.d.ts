import { type ProviderMethod } from './protocol';
export type WalletClientOptions = {
    walletOrigin: string;
};
/**
 * App-side provider. The iframe stays on the wallet origin for the life of the page.
 * A request is sent as soon as the frame exists, and sent again whenever the drawer
 * says it is ready. That covers a connect that started on the password screen.
 * cancel() rejects every open request and tells the drawer to drop its card, so a
 * closed drawer does not count as a signature. close() also drops the iframe.
 */
export declare class WalletClient {
    readonly walletOrigin: string;
    /** Called when the wallet origin says its stored wallet was forgotten, created, or restored. */
    onVaultChanged: (() => void) | null;
    private iframe;
    private readonly pending;
    constructor(options: WalletClientOptions);
    attach(iframe: HTMLIFrameElement): void;
    drawerUrl(): string;
    handleMessage: (event: MessageEvent) => void;
    request(method: ProviderMethod, params?: unknown): Promise<unknown>;
    /**
     * Hide path. Rejects open requests and tells the still-mounted drawer to drop
     * its card. The iframe stays attached. Nothing is signed.
     */
    cancel(): void;
    /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
    close(): void;
    private rejectPending;
    /**
     * Send one unanswered request. A frame that is not listening yet keeps it pending.
     * A closed window still has a contentWindow, and postMessage throws. That is the
     * same case: the request stays pending for the next ready, or for cancel.
     * Parameters that cannot be cloned are a different failure: reject that request
     * and drop it, so a later ready does not send it again.
     */
    private post;
    private resend;
    /** Fire-and-forget. A drawer that has not loaded yet has nothing to cancel. */
    private postClose;
}
