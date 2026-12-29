import { useContext, useState } from 'react'
import { ComputerContext, Modal } from '@bitcoin-computer/components'
import { NftHelper } from '@bitcoin-computer/TBC721'
import { Link } from 'react-router-dom'
import { Image as ImageIcon } from 'lucide-react'
import { VITE_NFT_MOD_SPEC } from '../constants/modSpecs'
import { Loader } from '../utils'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function SuccessContent(id: string) {
  return (
    <>
      <div className="p-4 md:p-5">
        <p className="text-muted-foreground">
          Congratulations! You minted an nft. Click{' '}
          <Link
            to={`/objects/${id}`}
            className="font-medium text-primary hover:underline"
            onClick={() => {
              Modal.hideModal('success-modal')
            }}
          >
            here
          </Link>{' '}
          to see it.
        </p>
      </div>
      <div className="flex items-center border-t border-border p-4 md:p-5">
        <Button type="button" onClick={() => Modal.hideModal('success-modal')}>
          Close
        </Button>
      </div>
    </>
  )
}

function ErrorContent(msg: string) {
  return (
    <>
      <div className="p-4 md:p-5">
        <p>
          Something went wrong.
          <br />
          <br />
          {msg}
        </p>
      </div>
      <div className="flex items-center border-t border-border p-4 md:p-5">
        <Button
          type="button"
          onClick={() => {
            Modal.hideModal('error-modal')
          }}
        >
          Close
        </Button>
      </div>
    </>
  )
}

const Image = ({ url }: { url: string }) => {
  if (url)
    return (
      <img
        className="h-full max-h-full w-full rounded-l-lg object-contain"
        src={url}
        alt=""
        crossOrigin="anonymous"
      />
    )
  return (
    <div className="mb-4 flex h-full w-full items-center justify-center rounded-md bg-muted">
      <ImageIcon className="size-10 text-muted-foreground" aria-hidden="true" />
    </div>
  )
}

export default function Mint() {
  const computer = useContext(ComputerContext)
  const [successRev, setSuccessRev] = useState('')
  const [errorMsg, setErrorMsg] = useState('')

  const [name, setName] = useState('')
  const [symbol, setSymbol] = useState('')
  const [url, setUrl] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const navigate = useNavigate()

  const onSubmit = async (e: React.SyntheticEvent) => {
    e.preventDefault()
    try {
      setIsLoading(true)
      const nftHelper = new NftHelper(computer, VITE_NFT_MOD_SPEC)
      const nft = await nftHelper.mint(name, symbol, url)
      setSuccessRev(nft._id)
      setIsLoading(false)
      navigate(`/objects/${nft._id}`, { state: { isNew: true } })
    } catch (err) {
      setIsLoading(false)
      if (err instanceof Error) {
        setErrorMsg(err.message)
        Modal.showModal('error-modal')
      }
    }
  }

  const ButtonLabel = () =>
    isLoading ? (
      <>
        Minting <Loader />
      </>
    ) : (
      <>Mint NFT</>
    )

  return (
    <Card className="mb-4">
      <div className="w-full">
        <div className="grid w-full gap-4 lg:grid-cols-3">
          <div className="min-h-48 lg:col-span-2">
            <Image url={url} />
          </div>
          <div className="px-4 pb-4 lg:col-span-1 lg:py-4 lg:pr-4 lg:pl-0">
            <form onSubmit={onSubmit} className="w-full">
              <div className="mb-6 grid gap-6">
                <div className="grid gap-2">
                  <Label htmlFor="name">Name</Label>
                  <Input
                    type="text"
                    id="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="symbol">Artist</Label>
                  <Input
                    type="text"
                    id="symbol"
                    value={symbol}
                    onChange={(e) => setSymbol(e.target.value)}
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="imageUrl">Image URL</Label>
                  <Input
                    type="text"
                    id="imageUrl"
                    value={url}
                    onChange={(e) => {
                      setUrl(e.target.value)
                    }}
                    placeholder="https://example.com/image.jpg"
                  />
                </div>
              </div>
              <Button type="submit" disabled={isLoading}>
                <ButtonLabel />
              </Button>
            </form>
          </div>
        </div>
      </div>

      <Modal.Component
        title={'Success'}
        content={SuccessContent}
        contentData={successRev}
        id={'success-modal'}
      />
      <Modal.Component
        title={'Error'}
        content={ErrorContent}
        contentData={errorMsg}
        id={'error-modal'}
      />
    </Card>
  )
}
