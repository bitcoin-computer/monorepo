import { Badge } from '@/components/ui/badge'
import { chainName, isMainnet, networkName } from './format'

export function NetworkBadge({ chain, network }: { chain: string; network: string }) {
  const mainnet = isMainnet(network)
  return (
    <Badge
      variant={mainnet ? 'destructive' : 'secondary'}
      className={
        mainnet
          ? 'uppercase'
          : 'bg-[var(--bc-status-info-bg)] text-[var(--bc-status-info-text)] uppercase'
      }
    >
      {chain} {networkName(network)}
    </Badge>
  )
}

/** One sentence that says which coins the user is looking at. */
export function NetworkNote({ chain, network }: { chain: string; network: string }) {
  if (isMainnet(network)) {
    return (
      <p className="bc-banner bc-banner-danger">
        {chainName(chain)} mainnet. Payments cannot be reversed.
      </p>
    )
  }
  return (
    <p className="bc-banner bc-banner-info">
      {chainName(chain)} {networkName(network).toLowerCase()}. Coins on this network have no real
      value.
    </p>
  )
}
