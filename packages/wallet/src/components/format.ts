const CHAIN_NAMES: Record<string, string> = {
  BTC: 'Bitcoin',
  LTC: 'Litecoin',
  DOGE: 'Dogecoin',
  PEPE: 'Pepe',
}

export function chainName(chain: string): string {
  return CHAIN_NAMES[chain] ?? chain
}

export function networkName(network: string): string {
  if (network === 'mainnet' || network === 'livenet') return 'Mainnet'
  if (network === 'testnet') return 'Testnet'
  if (network === 'regtest') return 'Regtest'
  return network
}

export function isMainnet(network: string): boolean {
  return network === 'mainnet' || network === 'livenet'
}

export function shortenMiddle(value: string, head = 8, tail = 6): string {
  if (value.length <= head + tail + 1) return value
  return `${value.slice(0, head)}…${value.slice(-tail)}`
}

const BALANCE_REFRESH = 'bc-wallet-balance'

export function requestBalanceRefresh(): void {
  window.dispatchEvent(new Event(BALANCE_REFRESH))
}

export function onBalanceRefresh(refresh: () => void): () => void {
  const run = () => refresh()
  window.addEventListener(BALANCE_REFRESH, run)
  return () => window.removeEventListener(BALANCE_REFRESH, run)
}
