/**
 * Runtime origins for DEX, explorer, and the compute-market placeholder.
 * Official hostnames belong in the example env, not in these defaults.
 * This file is mounted alone into each app container, so it stays self-contained.
 * src/provider/app-config.ts is the same logic for the browser bundle.
 * test/app-config.test.ts fails if the two copies drift.
 */

export const APP_CONFIG_KEYS = [
  'WALLET_ORIGIN',
  'DEX_ORIGIN',
  'EXPLORER_ORIGIN',
  'MARKET_ORIGIN',
  'NODE_URL',
  'USER_CONTENT_ORIGIN',
  'FRAME_ANCESTORS',
  'CHAIN',
  'NETWORK',
]

const LOCAL = {
  WALLET_ORIGIN: 'http://localhost:1033',
  DEX_ORIGIN: 'http://localhost:1030',
  EXPLORER_ORIGIN: 'http://localhost:1032',
  MARKET_ORIGIN: 'http://localhost:1034',
  NODE_URL: 'http://127.0.0.1:1031',
  USER_CONTENT_ORIGIN: 'http://localhost:1036',
  FRAME_ANCESTORS: 'http://localhost:1030 http://localhost:1032 http://localhost:1034',
  CHAIN: 'LTC',
  NETWORK: 'regtest',
}

const ALIASES = {
  NODE_URL: ['NODE_URL', 'VITE_URL'],
  CHAIN: ['CHAIN', 'VITE_CHAIN'],
  NETWORK: ['NETWORK', 'VITE_NETWORK'],
}

function pick(env, keys) {
  for (const key of keys) {
    const value = env[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (trimmed && trimmed !== 'undefined' && trimmed !== 'null') return trimmed
  }
  return undefined
}

export function configFromEnv(env = {}) {
  const config = {}
  for (const key of APP_CONFIG_KEYS) {
    const aliases = ALIASES[key] || [key]
    config[key] = pick(env, aliases) || LOCAL[key]
  }
  return config
}

export function publicAppConfigScript(config) {
  return `window.__BC_APP_CONFIG__ = ${JSON.stringify(config)}\n`
}
