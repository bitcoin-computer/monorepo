import { connectionFrom, type StoredConnection } from './connection'
import { CLOSED, PROVIDER_CHANNEL, type ProviderMethod, type ProviderResponse } from './protocol'
import { isRecord } from './protocol'

export type WalletClientOptions = {
  walletOrigin: string
}

/**
 * App-side provider. The iframe stays on the wallet origin for the life of the page.
 * A request is sent as soon as the frame exists, and sent again whenever the drawer
 * says it is ready. That covers a connect that started on the password screen.
 * cancel() rejects every open request and tells the drawer to drop its card, so a
 * closed drawer does not count as a signature. close() also drops the iframe.
 */
export class WalletClient {
  readonly walletOrigin: string
  onAccount: ((account: StoredConnection | null) => void) | null = null
  private iframe: HTMLIFrameElement | null = null
  private readonly pending = new Map<
    string,
    {
      method: ProviderMethod
      params?: unknown
      resolve: (value: unknown) => void
      reject: (error: Error) => void
    }
  >()

  constructor(options: WalletClientOptions) {
    this.walletOrigin = options.walletOrigin
  }

  attach(iframe: HTMLIFrameElement): void {
    this.iframe = iframe
  }

  drawerUrl(): string {
    return new URL('/drawer', this.walletOrigin).href
  }

  handleMessage = (event: MessageEvent): void => {
    if (event.origin !== this.walletOrigin) return
    if (!this.iframe || event.source !== this.iframe.contentWindow) return
    if (!isRecord(event.data) || event.data.channel !== PROVIDER_CHANNEL) return
    if (event.data.ready === true) {
      this.resend()
      return
    }
    // ready false means the drawer restarted (lock, or a remount). The request stays
    // open and is sent again on the next ready. Closing the drawer is what rejects it.
    if (event.data.ready === false) return
    if ('account' in event.data) {
      if (event.data.account === null) this.onAccount?.(null)
      else {
        const account = connectionFrom(event.data.account)
        if (account) this.onAccount?.(account)
      }
      return
    }
    if (typeof event.data.id !== 'string') return
    const waiting = this.pending.get(event.data.id)
    if (!waiting) return
    this.pending.delete(event.data.id)
    const body = event.data as ProviderResponse
    if (body.error) waiting.reject(new Error(body.error.message || 'Wallet error'))
    else waiting.resolve(body.result)
  }

  request(method: ProviderMethod, params?: unknown): Promise<unknown> {
    const id = crypto.randomUUID()
    const result = new Promise((resolve, reject) => {
      this.pending.set(id, { method, params, resolve, reject })
    })
    this.post(id)
    return result
  }

  /**
   * Hide path. Rejects open requests and tells the still-mounted drawer to drop
   * its card. The iframe stays attached. Nothing is signed.
   */
  cancel(): void {
    this.rejectPending()
    this.postClose()
  }

  /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
  close(): void {
    this.rejectPending()
    this.iframe = null
  }

  private rejectPending(): void {
    for (const waiting of this.pending.values()) waiting.reject(new Error(CLOSED))
    this.pending.clear()
  }

  /**
   * Send one unanswered request. A frame that is not listening yet keeps it pending.
   * A closed window still has a contentWindow, and postMessage throws. That is the
   * same case: the request stays pending for the next ready, or for cancel.
   */
  private post(id: string): void {
    const item = this.pending.get(id)
    const target = this.iframe?.contentWindow
    if (!item || !target) return
    try {
      target.postMessage(
        { channel: PROVIDER_CHANNEL, id, method: item.method, params: item.params },
        this.walletOrigin,
      )
    } catch {
      // The request stays in pending. Rejecting it here would be unhandled:
      // the throw happens before request() can return the promise.
    }
  }

  private resend(): void {
    for (const id of this.pending.keys()) this.post(id)
  }

  /** Fire-and-forget. A drawer that has not loaded yet has nothing to cancel. */
  private postClose(): void {
    const target = this.iframe?.contentWindow
    if (!target) return
    try {
      target.postMessage(
        { channel: PROVIDER_CHANNEL, id: crypto.randomUUID(), method: 'close' },
        this.walletOrigin,
      )
    } catch {
      // The frame is already gone, so there is no card to drop.
    }
  }
}
