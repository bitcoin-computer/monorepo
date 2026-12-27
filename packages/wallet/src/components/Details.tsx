import { useContext, useState } from 'react'
import { ComputerContext } from '@bitcoin-computer/components'
import { CopyButton } from './CopyButton'
import { chainName, networkName } from './format'
import { NetworkNote } from './NetworkBadge'
import { PageHeader } from './PageHeader'

function Row({ label, value, copy }: { label: string; value: string; copy?: boolean }) {
  return (
    <div className="grid gap-1 border-b border-border py-3.5 last:border-0">
      <div className="flex items-center justify-between gap-3">
        <dt className="bc-kicker">{label}</dt>
        {copy ? <CopyButton value={value} /> : null}
      </div>
      <dd className="bc-mono break-all text-foreground">{value}</dd>
    </div>
  )
}

export const Details = () => {
  const computer = useContext(ComputerContext)
  const [advanced, setAdvanced] = useState(false)
  const chain = computer.getChain()
  const network = computer.getNetwork()

  return (
    <>
      <PageHeader
        title="Account"
        description="This device stores an encrypted recovery phrase. Lock the wallet when you step away."
      />
      <div className="mb-6 max-w-2xl">
        <NetworkNote chain={chain} network={network} />
      </div>
      <dl className="bc-panel max-w-2xl px-4 sm:px-5">
        <Row label="Address" value={computer.getAddress()} copy />
        <Row label="Public key" value={computer.getPublicKey()} copy />
        <Row label="Chain" value={`${chainName(chain)} (${chain})`} />
        <Row label="Network" value={networkName(network)} />
      </dl>
      <div className="mt-4 max-w-2xl">
        <button type="button" className="bc-text-button" onClick={() => setAdvanced((open) => !open)}>
          {advanced ? 'Hide technical details' : 'Technical details'}
        </button>
        {advanced ? (
          <dl className="bc-panel mt-3 px-4 sm:px-5">
            <Row label="Path" value={computer.getPath()} />
            <Row label="Node URL" value={computer.getUrl()} />
          </dl>
        ) : null}
      </div>
    </>
  )
}
