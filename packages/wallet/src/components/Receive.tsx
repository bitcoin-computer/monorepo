import { ComputerContext } from '@bitcoin-computer/components'
import { useContext, useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { CopyButton } from './CopyButton'
import { chainName, networkName } from './format'
import { NetworkNote } from './NetworkBadge'
import { PageHeader } from './PageHeader'

export function Receive() {
  const computer = useContext(ComputerContext)
  const address = computer.getAddress()
  const chain = computer.getChain()
  const network = computer.getNetwork()
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    QRCode.toDataURL(address, {
      width: 240,
      margin: 1,
      color: { dark: '#111827', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (live) setQr(url)
      })
      .catch(() => {
        if (live) setQr(null)
      })
    return () => {
      live = false
    }
  }, [address])

  return (
    <>
      <PageHeader
        title="Receive"
        description={`Share this address to receive ${chainName(chain)}.`}
      />
      <div className="mb-6 max-w-md">
        <NetworkNote chain={chain} network={network} />
      </div>
      <section className="bc-panel max-w-md p-5 text-center sm:p-6">
        <p className="text-sm leading-5 text-muted-foreground">
          Only send {chain} on {networkName(network).toLowerCase()} to this address.
        </p>
        {qr ? (
          <img
            src={qr}
            alt="QR code for this address"
            className="mx-auto mt-5 size-60 rounded-lg border border-border bg-[#ffffff] p-3"
          />
        ) : (
          <div className="bc-skeleton mx-auto mt-5 size-60" aria-hidden="true" />
        )}
        <p className="bc-inset bc-mono mt-5 px-3 py-3 break-all text-foreground" data-testid="receive-address">
          {address}
        </p>
        <div className="mt-4 flex justify-center">
          <CopyButton value={address} label="Copy address" />
        </div>
      </section>
    </>
  )
}
