import { connectionFrom } from './connection';
import { CLOSED, PROVIDER_CHANNEL } from './protocol';
import { isRecord } from './protocol';
/**
 * App-side provider. The iframe stays on the wallet origin for the life of the page.
 * A request is sent as soon as the frame exists, and sent again whenever the drawer
 * says it is ready. That covers a connect that started on the password screen.
 * cancel() rejects every open request and tells the drawer to drop its card, so a
 * closed drawer does not count as a signature. close() also drops the iframe.
 */
export class WalletClient {
    constructor(options) {
        this.onAccount = null;
        this.iframe = null;
        this.pending = new Map();
        this.handleMessage = (event) => {
            if (event.origin !== this.walletOrigin)
                return;
            if (!this.iframe || event.source !== this.iframe.contentWindow)
                return;
            if (!isRecord(event.data) || event.data.channel !== PROVIDER_CHANNEL)
                return;
            if (event.data.ready === true) {
                this.resend();
                return;
            }
            // ready false means the drawer restarted (lock, or a remount). The request stays
            // open and is sent again on the next ready. Closing the drawer is what rejects it.
            if (event.data.ready === false)
                return;
            if ('account' in event.data) {
                if (event.data.account === null)
                    this.onAccount?.(null);
                else {
                    const account = connectionFrom(event.data.account);
                    if (account)
                        this.onAccount?.(account);
                }
                return;
            }
            if (typeof event.data.id !== 'string')
                return;
            const waiting = this.pending.get(event.data.id);
            if (!waiting)
                return;
            this.pending.delete(event.data.id);
            const body = event.data;
            if (body.error)
                waiting.reject(new Error(body.error.message || 'Wallet error'));
            else
                waiting.resolve(body.result);
        };
        this.walletOrigin = options.walletOrigin;
    }
    attach(iframe) {
        this.iframe = iframe;
    }
    drawerUrl() {
        return new URL('/drawer', this.walletOrigin).href;
    }
    request(method, params) {
        const id = crypto.randomUUID();
        const result = new Promise((resolve, reject) => {
            this.pending.set(id, { method, params, resolve, reject });
        });
        this.post(id);
        return result;
    }
    /**
     * Hide path. Rejects open requests and tells the still-mounted drawer to drop
     * its card. The iframe stays attached. Nothing is signed.
     */
    cancel() {
        this.rejectPending();
        this.postClose();
    }
    /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
    close() {
        this.rejectPending();
        this.iframe = null;
    }
    rejectPending() {
        for (const waiting of this.pending.values())
            waiting.reject(new Error(CLOSED));
        this.pending.clear();
    }
    /**
     * Send one unanswered request. A frame that is not listening yet keeps it pending.
     * A closed window still has a contentWindow, and postMessage throws. That is the
     * same case: the request stays pending for the next ready, or for cancel.
     */
    post(id) {
        const item = this.pending.get(id);
        const target = this.iframe?.contentWindow;
        if (!item || !target)
            return;
        try {
            target.postMessage({ channel: PROVIDER_CHANNEL, id, method: item.method, params: item.params }, this.walletOrigin);
        }
        catch {
            // The request stays in pending. Rejecting it here would be unhandled:
            // the throw happens before request() can return the promise.
        }
    }
    resend() {
        for (const id of this.pending.keys())
            this.post(id);
    }
    /** Fire-and-forget. A drawer that has not loaded yet has nothing to cancel. */
    postClose() {
        const target = this.iframe?.contentWindow;
        if (!target)
            return;
        try {
            target.postMessage({ channel: PROVIDER_CHANNEL, id: crypto.randomUUID(), method: 'close' }, this.walletOrigin);
        }
        catch {
            // The frame is already gone, so there is no card to drop.
        }
    }
}
