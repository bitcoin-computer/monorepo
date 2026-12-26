import { Computer } from '@bitcoin-computer/lib'
import { useContext, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Image as ImageIcon, Loader2 } from 'lucide-react'
import { ComputerContext, InlineAlert } from '@bitcoin-computer/components'
import { NFT } from '@bitcoin-computer/TBC721'
import { NFTCard } from './Card'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'

// eslint-disable-next-line
export type Class = new (...args: any) => any

export type UserQuery<T extends Class> = Partial<{
  mod: string
  publicKey: string
  limit: number
  offset: number
  order: 'ASC' | 'DESC'
  ids: string[]
  contract: {
    class: T
    args?: ConstructorParameters<T>
  }
}>

function HomePageCard({ content }: { content: string | (() => JSX.Element) }) {
  return (
    <Card className="w-80">
      <CardContent>
        <pre className="overflow-auto text-xs text-muted-foreground">
          {typeof content === 'function' ? content() : content}
        </pre>
      </CardContent>
    </Card>
  )
}

function ValueComponent({ rev, computer }: { rev: string; computer: Computer }) {
  const [nft, setNft] = useState<NFT>()
  const [errorMsg, setMsgError] = useState('')
  const [loading, setLoading] = useState<boolean>(true)

  useEffect(() => {
    const fetch = async () => {
      try {
        const synced = await computer.sync<typeof NFT>(rev)
        setNft(synced)
      } catch (err) {
        if (err instanceof Error) setMsgError(`Error: ${err.message}`)
      }
      setLoading(false)
    }
    fetch()
  }, [computer, rev])

  if (loading) {
    return <SkeletonCard />
  }

  if (errorMsg) {
    return <HomePageCard content={errorMsg} />
  }

  return <NFTCard nft={nft} userPublicKey={computer.getPublicKey()} />
}

function RevLink({ rev, computer }: { rev: string; computer: Computer }) {
  return (
    <div key={rev}>
      <Link to={`/objects/${rev}`} className="block text-foreground">
        <ValueComponent rev={rev} computer={computer} />
      </Link>
    </div>
  )
}

function FromRevs({ revs, computer }: { revs: string[]; computer: Computer }) {
  const cols: string[][] = [[], [], [], []]

  revs.forEach((rev, index) => {
    const colNumber = index % 4
    cols[colNumber].push(rev)
  })
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
      {cols.map((col, index) => (
        <div className="grid gap-4" key={index}>
          {col.map((rev) => (
            <RevLink key={rev} rev={rev} computer={computer} />
          ))}
        </div>
      ))}
    </div>
  )
}

function Pagination({
  isPrevAvailable,
  handlePrev,
  isNextAvailable,
  handleNext,
}: {
  isPrevAvailable: boolean
  handlePrev: () => Promise<void>
  isNextAvailable: boolean
  handleNext: () => Promise<void>
  revs: string[]
}) {
  return (
    <nav className="mt-6 flex items-center" aria-label="Table navigation">
      <div className="inline-flex items-center">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="rounded-r-none"
          disabled={!isPrevAvailable}
          onClick={handlePrev}
          aria-label="Previous"
        >
          <ChevronLeft />
        </Button>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="rounded-l-none border-l-0"
          disabled={!isNextAvailable}
          onClick={handleNext}
          aria-label="Next"
        >
          <ChevronRight />
        </Button>
      </div>
    </nav>
  )
}

const SkeletonCard = () => (
  <Card role="status" className="animate-pulse">
    <div className="flex h-48 items-center justify-center bg-muted">
      <ImageIcon className="size-10 text-muted-foreground" aria-hidden="true" />
    </div>
    <CardHeader>
      <div className="mb-2 h-6 w-3/4 rounded-full bg-muted"></div>
      <div className="h-4 w-1/2 rounded-full bg-muted"></div>
    </CardHeader>
    <span className="sr-only">Loading...</span>
  </Card>
)

export default function WithPagination<T extends Class>(q: UserQuery<T>) {
  const contractsPerPage = 12
  const computer = useContext(ComputerContext)
  const [pageNum, setPageNum] = useState(0)
  const [isNextAvailable, setIsNextAvailable] = useState(true)
  const [isPrevAvailable, setIsPrevAvailable] = useState(pageNum > 0)
  const [showNoAsset, setShowNoAsset] = useState(false)
  const [revs, setRevs] = useState<string[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<string | null>(null)
  const location = useLocation()
  const params = Object.fromEntries(new URLSearchParams(location.search))

  useEffect(() => {
    const fetch = async () => {
      setListLoading(true)
      setListError(null)
      try {
        const query = { ...q, ...params }
        query.offset = contractsPerPage * pageNum
        query.limit = contractsPerPage + 1
        query.order = 'DESC'
        const result = await computer.getOUTXOs(query)
        setIsNextAvailable(result.length > contractsPerPage)
        setRevs(result.slice(0, contractsPerPage))
        if (pageNum === 0 && result?.length === 0) {
          setShowNoAsset(true)
        }
      } catch (err) {
        setRevs([])
        setListError(err instanceof Error ? err.message : 'Failed to load NFTs')
      } finally {
        setListLoading(false)
      }
    }
    fetch()
  }, [computer, pageNum])

  const handleNext = async () => {
    setIsPrevAvailable(true)
    setPageNum(pageNum + 1)
  }

  const handlePrev = async () => {
    setIsNextAvailable(true)
    if (pageNum - 1 === 0) setIsPrevAvailable(false)
    setPageNum(pageNum - 1)
  }

  return (
    <div className="relative w-full">
      {listLoading ? (
        <div className="flex h-32 items-center justify-center text-muted-foreground">
          <Loader2 className="me-3 size-4 animate-spin" aria-hidden="true" />
          Loading...
        </div>
      ) : listError ? (
        <InlineAlert variant="error" title="Could not load NFTs">
          {listError}
        </InlineAlert>
      ) : (
        <>
          <FromRevs revs={revs} computer={computer} />
          {!(pageNum === 0 && revs && revs.length === 0) && (
            <Pagination
              revs={revs}
              isPrevAvailable={isPrevAvailable}
              handlePrev={handlePrev}
              isNextAvailable={isNextAvailable}
              handleNext={handleNext}
            />
          )}
          {pageNum === 0 && revs && revs.length === 0 && showNoAsset && (
            <h1 className="mx-auto mb-4 w-full text-center text-2xl font-extrabold tracking-tight text-foreground">
              No Assets
            </h1>
          )}
        </>
      )}
    </div>
  )
}

export const Gallery = {
  FromRevs,
  WithPagination,
}
