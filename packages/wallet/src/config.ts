import { configFrom, type WalletConfig } from './wallet-env'

/** The local explorer is the default in development, so `npm start` needs no .env. */
export const explorerURL =
  import.meta.env.VITE_EXPLORER_URL || (import.meta.env.DEV ? 'http://localhost:1032' : '')

function liveEnv(): Record<string, string | undefined> {
  const fromVite: Record<string, string | undefined> = {}
  const url = import.meta.env.VITE_URL
  const chain = import.meta.env.VITE_CHAIN
  const network = import.meta.env.VITE_NETWORK
  if (typeof url === 'string') fromVite.VITE_URL = url
  if (typeof chain === 'string') fromVite.VITE_CHAIN = chain
  if (typeof network === 'string') fromVite.VITE_NETWORK = network
  const runtime = (window as unknown as { __BC_WALLET_CONFIG__?: Record<string, string> })
    .__BC_WALLET_CONFIG__
  return { ...fromVite, ...runtime }
}

export function readConfig(): WalletConfig {
  const runtime = (window as unknown as { __BC_WALLET_CONFIG__?: Record<string, string> })
    .__BC_WALLET_CONFIG__
  if (import.meta.env.PROD && !runtime) {
    throw new Error('Missing /config.js. This build has no wallet or node origin.')
  }
  return configFrom({
    env: liveEnv(),
    pageOrigin: window.location.origin,
    dev: import.meta.env.DEV,
  })
}
