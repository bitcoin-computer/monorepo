import { ATTESTATION_VERSION } from './copy'

/** Per-origin local acknowledgement. A text change bumps ATTESTATION_VERSION and re-prompts. */
export const ACK_STORAGE_KEY = 'bc.residency.ack'

export type Ack = {
  version: string
  timestamp: string
}

type AckStore = Pick<Storage, 'getItem' | 'setItem'>

export function readAck(storage: Pick<Storage, 'getItem'> = localStorage): Ack | null {
  try {
    const raw = storage.getItem(ACK_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<Ack>
    if (typeof parsed.version !== 'string' || typeof parsed.timestamp !== 'string') return null
    return { version: parsed.version, timestamp: parsed.timestamp }
  } catch {
    return null
  }
}

export function writeAck(ack: Ack, storage: AckStore = localStorage): void {
  storage.setItem(
    ACK_STORAGE_KEY,
    JSON.stringify({ version: ack.version, timestamp: ack.timestamp }),
  )
}

export function hasCurrentAck(ack: Ack | null, version = ATTESTATION_VERSION): boolean {
  return ack !== null && ack.version === version
}
