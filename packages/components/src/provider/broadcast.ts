import type { AppConfig } from './app-config'
import { isRecord } from './protocol'

export function txIdFromBroadcastBody(body: unknown): string {
  if (typeof body === 'string' && body.length > 0) return body
  if (isRecord(body)) {
    if (typeof body.txid === 'string' && body.txid.length > 0) return body.txid
    if (typeof body.result === 'string' && body.result.length > 0) return body.result
  }
  throw new Error('The node did not return a transaction id.')
}

/** The app broadcasts. The node returns the transaction id as JSON. */
export async function broadcastTx(config: AppConfig, hex: string): Promise<string> {
  const root = config.NODE_URL.replace(/\/$/, '')
  const response = await fetch(`${root}/v1/${config.CHAIN}/${config.NETWORK}/tx/post`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ hex }),
  })
  if (!response.ok) throw new Error(`Broadcast failed (${response.status}).`)
  return txIdFromBroadcastBody(await response.json())
}
