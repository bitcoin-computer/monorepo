import { Badge } from '@/components/ui/badge'
import { chainName, isMainnet, networkName } from './format'

export function NetworkBadge({ chain, network }: { chain: string; network: string }) {
  const mainnet = isMainnet(network)
  return (
    <Badge variant={mainnet ? 'destructive' : 'secondary'} className="uppercase">
      {chain} {networkName(network)}
    </Badge>
  )
}

/** One sentence that says which coins the user is looking at. */
export function NetworkNote({ chain, network }: { chain: string; network: string }) {
  if (isMainnet(network)) {
    return (
      <p className="rounded-lg border border-[var(--bc-danger-500)] bg-[var(--bc-status-danger-bg)] px-3 py-2 text-sm text-[var(--bc-status-danger-text)]">
        {chainName(chain)} mainnet. Payments cannot be reversed.
      </p>
    )
  }
  return (
    <p className="rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground">
      {chainName(chain)} {networkName(network).toLowerCase()}. Coins on this network have no real
      value.
    </p>
  )
}
