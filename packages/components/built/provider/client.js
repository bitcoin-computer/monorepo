import { CLOSED, PROVIDER_CHANNEL } from './protocol';
import { isRecord } from './protocol';
/**
 * App-side provider. The iframe is the wallet origin. Closing it rejects
 * every open request, so a closed drawer does not count as a signature.
 */
export class WalletClient {
    constructor(options) {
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
    /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
    close() {
        for (const waiting of this.pending.values())
            waiting.reject(new Error(CLOSED));
        this.pending.clear();
        this.queue.length = 0;
        this.opened = false;
        this.iframe = null;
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
