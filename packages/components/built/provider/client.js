import { connectionFrom } from './connection';
import { CLOSED, PROVIDER_CHANNEL } from './protocol';
import { isRecord } from './protocol';
/**
 * App-side provider. The iframe stays on the wallet origin for the life of the page.
 * cancel() rejects every open request and tells the drawer to drop its card, so a
 * closed drawer does not count as a signature. close() also drops the iframe.
 */
export class WalletClient {
    constructor(options) {
        this.onAccount = null;
        this.iframe = null;
        this.opened = false;
        this.queue = [];
        this.pending = new Map();
        this.handleMessage = (event) => {
            if (event.origin !== this.walletOrigin)
                return;
            if (!this.iframe || event.source !== this.iframe.contentWindow)
                return;
            if (!isRecord(event.data) || event.data.channel !== PROVIDER_CHANNEL)
                return;
            if (event.data.ready === true) {
                this.opened = true;
                this.flush();
                return;
            }
            if (event.data.ready === false) {
                this.opened = false;
                return;
            }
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
        if (this.iframe === iframe)
            return;
        this.iframe = iframe;
        this.opened = false;
    }
    drawerUrl() {
        return new URL('/drawer', this.walletOrigin).href;
    }
    request(method, params) {
        const id = crypto.randomUUID();
        const result = new Promise((resolve, reject) => {
            this.pending.set(id, { method, resolve, reject });
        });
        this.enqueue({ id, method, params });
        return result;
    }
    /**
     * Hide path. Rejects open requests and tells the still-mounted drawer to drop
     * its card. The iframe and a ready session stay attached.
     */
    cancel() {
        this.rejectPending();
        this.post({ id: crypto.randomUUID(), method: 'close' });
    }
    /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
    close() {
        this.rejectPending();
        this.opened = false;
        this.iframe = null;
    }
    rejectPending() {
        for (const waiting of this.pending.values())
            waiting.reject(new Error(CLOSED));
        this.pending.clear();
        this.queue.length = 0;
    }
    /** Fire-and-forget. A close that the drawer has not loaded yet has nothing to cancel. */
    post(item) {
        const target = this.iframe?.contentWindow;
        if (!this.opened || !target)
            return;
        target.postMessage({ channel: PROVIDER_CHANNEL, id: item.id, method: item.method, params: item.params }, this.walletOrigin);
    }
    enqueue(item) {
        const target = this.iframe?.contentWindow;
        if (!this.opened || !target) {
            this.queue.push(item);
            return;
        }
        target.postMessage({ channel: PROVIDER_CHANNEL, id: item.id, method: item.method, params: item.params }, this.walletOrigin);
    }
    flush() {
        const queued = this.queue.splice(0);
        for (const item of queued)
            this.enqueue(item);
    }
}
