import { connectionFrom, type StoredConnection } from './connection'
import { CLOSED, PROVIDER_CHANNEL, type ProviderMethod, type ProviderResponse } from './protocol'
import { isRecord } from './protocol'

export type WalletClientOptions = {
  walletOrigin: string
}

/**
 * App-side provider. The iframe stays on the wallet origin for the life of the page.
 * cancel() rejects every open request and tells the drawer to drop its card, so a
 * closed drawer does not count as a signature. close() also drops the iframe.
 */
export class WalletClient {
  readonly walletOrigin: string
  onAccount: ((account: StoredConnection | null) => void) | null = null
  private iframe: HTMLIFrameElement | null = null
  private opened = false
  private readonly queue: { id: string; method: ProviderMethod; params?: unknown }[] = []
  private readonly pending = new Map<
    string,
    { method: ProviderMethod; resolve: (value: unknown) => void; reject: (error: Error) => void }
  >()

  constructor(options: WalletClientOptions) {
    this.walletOrigin = options.walletOrigin
  }

  attach(iframe: HTMLIFrameElement): void {
    if (this.iframe === iframe) return
    this.iframe = iframe
    this.opened = false
  }

  drawerUrl(): string {
    return new URL('/drawer', this.walletOrigin).href
  }

  handleMessage = (event: MessageEvent): void => {
    if (event.origin !== this.walletOrigin) return
    if (!this.iframe || event.source !== this.iframe.contentWindow) return
    if (!isRecord(event.data) || event.data.channel !== PROVIDER_CHANNEL) return
    if (event.data.ready === true) {
      this.opened = true
      this.flush()
      return
    }
    if (event.data.ready === false) {
      this.opened = false
      return
    }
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
      this.pending.set(id, { method, resolve, reject })
    })
    this.enqueue({ id, method, params })
    return result
  }

  /**
   * Hide path. Rejects open requests and tells the still-mounted drawer to drop
   * its card. The iframe and a ready session stay attached.
   */
  cancel(): void {
    this.rejectPending()
    this.post({ id: crypto.randomUUID(), method: 'close' })
  }

  /** Drop the iframe. Pending signPsbt calls reject and nothing is signed. */
  close(): void {
    this.rejectPending()
    this.opened = false
    this.iframe = null
  }

  private rejectPending(): void {
    for (const waiting of this.pending.values()) waiting.reject(new Error(CLOSED))
    this.pending.clear()
    this.queue.length = 0
  }

  /** Fire-and-forget. A close that the drawer has not loaded yet has nothing to cancel. */
  private post(item: { id: string; method: ProviderMethod; params?: unknown }): void {
    const target = this.iframe?.contentWindow
    if (!this.opened || !target) return
    target.postMessage(
      { channel: PROVIDER_CHANNEL, id: item.id, method: item.method, params: item.params },
      this.walletOrigin,
    )
  }

  private enqueue(item: { id: string; method: ProviderMethod; params?: unknown }): void {
    const target = this.iframe?.contentWindow
    if (!this.opened || !target) {
      this.queue.push(item)
      return
    }
    target.postMessage(
      { channel: PROVIDER_CHANNEL, id: item.id, method: item.method, params: item.params },
      this.walletOrigin,
    )
  }

  private flush(): void {
    const queued = this.queue.splice(0)
    for (const item of queued) this.enqueue(item)
  }
}
