/**
 * Same behavior as ../../app-config.mjs. The container mounts that file by
 * itself, so the browser copy cannot import it. test/app-config.test.ts
 * checks the two copies still match.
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
] as const

export type AppConfig = Record<(typeof APP_CONFIG_KEYS)[number], string>

const LOCAL: AppConfig = {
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

const ALIASES: Partial<Record<keyof AppConfig, string[]>> = {
  NODE_URL: ['NODE_URL', 'VITE_URL'],
  CHAIN: ['CHAIN', 'VITE_CHAIN'],
  NETWORK: ['NETWORK', 'VITE_NETWORK'],
}

function pick(env: Record<string, string | undefined>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = env[key]
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (trimmed && trimmed !== 'undefined' && trimmed !== 'null') return trimmed
  }
  return undefined
}

/** Strips a path or trailing slash. A set but invalid value is an error. */
export function walletOriginOf(value: string | undefined, fallback: string): string {
  if (!value) return fallback
  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new Error(`WALLET_ORIGIN is not a valid origin: ${value}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`WALLET_ORIGIN is not a valid origin: ${value}`)
  }
  return url.origin
}

export function configFromEnv(env: Record<string, string | undefined> = {}): AppConfig {
  const config = {} as AppConfig
  for (const key of APP_CONFIG_KEYS) {
    config[key] = pick(env, ALIASES[key] || [key]) || LOCAL[key]
  }
  config.WALLET_ORIGIN = walletOriginOf(pick(env, ['WALLET_ORIGIN']), LOCAL.WALLET_ORIGIN)
  return config
}

export function publicAppConfigScript(config: Record<string, string>): string {
  return `window.__BC_APP_CONFIG__ = ${JSON.stringify(config)}\n`
}

type RuntimeConfig = Partial<AppConfig>

export function readAppConfig(runtime?: RuntimeConfig): AppConfig {
  const fromWindow =
    runtime ??
    (typeof window === 'undefined'
      ? undefined
      : (window as unknown as { __BC_APP_CONFIG__?: RuntimeConfig }).__BC_APP_CONFIG__)
  return configFromEnv(fromWindow ?? {})
}
