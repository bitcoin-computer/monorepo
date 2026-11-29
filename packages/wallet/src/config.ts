import { configFrom, type WalletConfig } from './wallet-env'

export const explorerURL = import.meta.env.VITE_EXPLORER_URL
  ? import.meta.env.VITE_EXPLORER_URL
  : ''

const PUBLIC_KEYS = [
  'WALLET_ORIGIN',
  'NODE_URL',
  'FRAME_ANCESTORS',
  'CHAIN',
  'NETWORK',
  'VITE_URL',
  'VITE_CHAIN',
  'VITE_NETWORK',
] as const

function liveEnv(): Record<string, string | undefined> {
  const meta = import.meta.env as Record<string, string | boolean | undefined>
  const fromVite: Record<string, string | undefined> = {}
  for (const key of PUBLIC_KEYS) {
    const value = meta[key]
    if (typeof value === 'string') fromVite[key] = value
  }
  const runtime = (window as unknown as { __BC_WALLET_CONFIG__?: Record<string, string> })
    .__BC_WALLET_CONFIG__
  return { ...fromVite, ...runtime }
}

export function readConfig(): WalletConfig {
  return configFrom({
    env: liveEnv(),
    pageOrigin: window.location.origin,
    dev: import.meta.env.DEV,
  })
}
