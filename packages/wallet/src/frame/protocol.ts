import type { EffectView, EncodeBuild } from '@bitcoin-computer/components'

export const FRAME_CHANNEL = 'bc-wallet-frame'

const SECRET_KEYS = ['mnemonic', 'privateKey', 'seed', 'passphrase', 'wif']

export type FrameRequest = {
  channel: typeof FRAME_CHANNEL
  id: string
  build: EncodeBuild
}

export type FrameResponse = {
  channel: typeof FRAME_CHANNEL
  id: string
  txHex?: string
  effect?: EffectView
  error?: { message: string }
}

/** The frame receives public encode inputs only. */
export function containsKeyMaterial(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  for (const [key, inner] of Object.entries(value as Record<string, unknown>)) {
    if (SECRET_KEYS.includes(key)) return true
    if (inner && typeof inner === 'object' && containsKeyMaterial(inner)) return true
  }
  return false
}
