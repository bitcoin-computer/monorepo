import { NFT } from '@bitcoin-computer/TBC721'
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

const SlideOut = ({ nft, userPublicKey }: { nft: NFT; userPublicKey: string }) => {
  if (nft._owners[0] === userPublicKey)
    return (
      <div className="absolute inset-x-0 bottom-0 translate-y-full bg-[var(--bc-success-500)] py-2 text-center font-bold text-white transition-transform duration-300 ease-in-out group-hover:translate-y-0">
        Your NFT
      </div>
    )

  if (nft.offerTxRev)
    return (
      <div className="absolute inset-x-0 bottom-0 translate-y-full bg-primary py-2 text-center font-bold text-primary-foreground transition-transform duration-300 ease-in-out group-hover:translate-y-0">
        Buy Now
      </div>
    )

  return <></>
}

export function NFTCard({ nft, userPublicKey }: { nft: NFT | undefined; userPublicKey: string }) {
  if (!nft) return <></>

  return (
    <Card className="group relative mb-0 overflow-hidden">
      <img
        className="h-auto w-full max-w-full"
        src={nft.url}
        alt="Image Preview"
        crossOrigin="anonymous"
      />
      <CardHeader>
        <CardTitle className="text-2xl font-bold break-words" title={nft.name}>
          {nft.name}
        </CardTitle>
        <CardDescription className="break-words" title={nft.artist}>
          {nft.artist}
        </CardDescription>
      </CardHeader>
      <SlideOut nft={nft} userPublicKey={userPublicKey} />
    </Card>
  )
}
