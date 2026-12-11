import { Buffer } from 'buffer'
import { Computer } from '@bitcoin-computer/lib'
import { networks, payments } from '@bitcoin-computer/nakamotojs'
import type { AppConfig } from './app-config'

/**
 * A public key with no known secret. It exists so a watch-only Computer
 * does not generate a mnemonic. It is not a user key.
 */
export const WATCH_PUBLIC_KEY =
  '020a6ece486f4e8ccbba59b689bbfb99a8dd6b49db498c6991d6845e002b5ddf8f'

export function watchAddress(chain: string, network: string): string {
  const net = networks.getNetwork(chain, network)
  const address = payments.p2pkh({
    pubkey: Buffer.from(WATCH_PUBLIC_KEY, 'hex'),
    network: net,
  }).address
  if (!address) throw new Error('Could not derive the watch-only address.')
  return address
}

export function watchOnlyComputer(config: AppConfig): Computer {
  return new Computer({
    address: watchAddress(config.CHAIN, config.NETWORK),
    publicKey: WATCH_PUBLIC_KEY,
    chain: config.CHAIN,
    network: config.NETWORK,
    url: config.NODE_URL,
  })
}

export function computerForSession(
  config: AppConfig,
  session: { connected: boolean; address?: string; publicKey?: string } | null,
): Computer {
  if (session?.connected && session.address && session.publicKey) {
    return new Computer({
      address: session.address,
      publicKey: session.publicKey,
      chain: config.CHAIN,
      network: config.NETWORK,
      url: config.NODE_URL,
    })
  }
  return watchOnlyComputer(config)
}

/** True when this computer holds a private key. Watch-only computers throw. */
export function canSignLocally(computer: { getPrivateKey(): string }): boolean {
  try {
    computer.getPrivateKey()
    return true
  } catch {
    return false
  }
}
