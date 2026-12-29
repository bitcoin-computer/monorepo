import { Dispatch, useContext, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  Modal,
  UtilsContext,
  ComputerContext,
  bigIntToStr,
  InlineAlert,
  FieldError,
} from '@bitcoin-computer/components'
import { Computer, SmartContract } from '@bitcoin-computer/lib'
import { TxWrapperHelper, PaymentHelper, PaymentMock, SaleHelper } from '@bitcoin-computer/swap'
import { NFT } from '@bitcoin-computer/TBC721'
import {
  VITE_TX_WRAPPER_MOD_SPEC,
  VITE_PAYMENT_MOD_SPEC,
  VITE_SALE_MOD_SPEC,
} from '../constants/modSpecs'
import { Loader } from '../utils'
import { parseListPrice } from '../utils/price'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'

const modalId = 'smart-object-bought-modal'

const getPrice = async (computer: Computer, nft: NFT) => {
  const txWrapperHelper = new TxWrapperHelper(computer, VITE_TX_WRAPPER_MOD_SPEC)
  const saleHelper = new SaleHelper(computer, VITE_SALE_MOD_SPEC)
  const saleTxn = await txWrapperHelper.decodeTx(nft.offerTxRev)
  // The offer is read from the NFT, so check that its sale moves this NFT as it is now.
  return saleHelper.checkSaleTx(saleTxn, { objectRev: await computer.latest(nft._id) })
}

function isListed(nft: SmartContract<typeof NFT>) {
  return nft && nft.offerTxRev
}

function isMine(computer: Computer, nft: SmartContract<typeof NFT>) {
  return nft && nft._owners[0] === computer.getPublicKey()
}

function ShowOwner({ computer, nft }: { computer: Computer; nft: SmartContract<typeof NFT> }) {
  if (!nft) throw new Error('NFT not found')

  return (
    <p className="my-3 text-muted-foreground">
      Owned by{' '}
      <Link
        to={`/?publicKey=${nft._owners[0]}`}
        className="font-medium text-primary hover:underline"
        onClick={() => {
          Modal.hideModal(modalId)
        }}
      >
        {nft._owners[0] == computer.getPublicKey()
          ? 'you'
          : `${nft._owners[0].substring(0, 18)}... `}
      </Link>
      .
    </p>
  )
}

const List = ({ computer, nft }: { computer: Computer; nft: NFT }) => {
  const [amount, setAmount] = useState<string>('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(false)
  const { toast } = UtilsContext.useUtilsComponents()

  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setAmountError(null)

    // Validate before broadcasting anything, so an invalid price can't leave the
    // NFT listed without a sale.
    let satoshis: bigint
    try {
      satoshis = parseListPrice(amount)
    } catch (err) {
      setAmountError(err instanceof Error ? err.message : 'Provide a valid amount')
      return
    }

    try {
      setIsLoading(true)
      const txWrapperHelper = new TxWrapperHelper(computer, VITE_TX_WRAPPER_MOD_SPEC)
      const { tx: wrappedTx } = await txWrapperHelper.createWrappedTx(
        computer.getPublicKey(),
        computer.getUrl(),
      )
      const offerTxId = await computer.broadcast(wrappedTx)
      await nft.list(offerTxId)

      const saleHelper = new SaleHelper(computer, VITE_SALE_MOD_SPEC)
      const mock = new PaymentMock(satoshis)
      const { tx: saleTx } = await saleHelper.createSaleTx(nft, mock)
      if (!saleTx) {
        toast.error('Failed to list NFT for sale.')
        return
      }

      const { tx: offerTxWithSaleTx } = await txWrapperHelper.addSaleTx(offerTxId, saleTx)

      await computer.broadcast(offerTxWithSaleTx)
      toast.success(`You listed this NFT for ${amount} ${computer.getChain()}`)
      setAmount('')
    } catch {
      toast.error('Failed to create sell offer')
    } finally {
      setIsLoading(false)
    }
  }

  const ButtonLabel = () =>
    isLoading ? (
      <>
        Listing <Loader />
      </>
    ) : (
      <>List for Sale</>
    )

  return (
    <>
      <Separator className="my-4" />
      <form onSubmit={onSubmit}>
        <div className="flex flex-row items-center">
          <Input
            type="number"
            id="list-for-sale"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
              if (amountError) setAmountError(null)
            }}
            className="flex-1"
            placeholder={`Amount in ${computer.getChain()}`}
            aria-invalid={Boolean(amountError)}
            required
          />
          <Button type="submit" className="ml-3 w-full sm:w-auto" disabled={isLoading}>
            <ButtonLabel />
          </Button>
        </div>
        <FieldError>{amountError}</FieldError>
      </form>
    </>
  )
}

const UnList = ({ nft }: { nft: NFT }) => {
  const { toast } = UtilsContext.useUtilsComponents()
  const [isLoading, setIsLoading] = useState<boolean>(false)

  const onClick = async () => {
    try {
      setIsLoading(true)
      await nft.unlist()
      toast.success('You unlisted this NFT.')
    } catch {
      toast.error('Failed to unlist NFT')
    } finally {
      setIsLoading(false)
    }
  }

  const ButtonLabel = () =>
    isLoading ? (
      <>
        Un-Listing <Loader />
      </>
    ) : (
      <>Un-List</>
    )

  return (
    <>
      <Separator className="my-4" />
      <Button type="button" onClick={onClick} disabled={isLoading}>
        <ButtonLabel />
      </Button>
    </>
  )
}

const Buy = ({
  computer,
  nft,
  setFunctionResult,
}: {
  computer: Computer
  nft: SmartContract<typeof NFT>
  setFunctionResult: Dispatch<React.SetStateAction<string>>
}) => {
  const { toast } = UtilsContext.useUtilsComponents()
  const [price, setPrice] = useState<bigint>(0n)
  const [isLoadingPrice, setIsLoadingPrice] = useState<boolean>(true)
  const [priceError, setPriceError] = useState<string | null>(null)
  const [isBuying, setIsBuying] = useState<boolean>(false)

  useEffect(() => {
    const fetch = async () => {
      try {
        setPriceError(null)
        setPrice(await getPrice(computer, nft))
      } catch {
        setPriceError('Failed to fetch price of NFT.')
      } finally {
        setIsLoadingPrice(false)
      }
    }
    fetch()
  }, [computer, nft])

  const onClick = async () => {
    try {
      setIsBuying(true)
      const txWrapperHelper = new TxWrapperHelper(computer, VITE_TX_WRAPPER_MOD_SPEC)
      const saleHelper = new SaleHelper(computer, VITE_SALE_MOD_SPEC)
      const paymentHelper = new PaymentHelper(computer, VITE_PAYMENT_MOD_SPEC)
      const saleTxn = await txWrapperHelper.decodeTx(nft.offerTxRev)
      const nftSatoshis = await saleHelper.checkSaleTx(saleTxn, {
        objectRev: await computer.latest(nft._id),
      })
      const { tx: paymentTx } = await paymentHelper.createPaymentTx(nftSatoshis)
      const paymentTxId = await computer.broadcast(paymentTx)
      const payment = await paymentHelper.getPayment(paymentTxId)
      const finalTx = await SaleHelper.finalizeSaleTx(
        saleTxn,
        payment,
        computer.toScriptPubKey() as Buffer,
      )

      await computer.fund(finalTx)
      await computer.sign(finalTx)
      await computer.broadcast(finalTx)
      setFunctionResult(nft._id)
      Modal.showModal(modalId)
      setIsLoadingPrice(false)
    } catch (error) {
      setIsLoadingPrice(false)
      toast.error(error instanceof Error ? error.message : 'Failed to buy NFT')
    } finally {
      setIsBuying(false)
    }
  }

  const amount = isLoadingPrice ? <Loader /> : <>{bigIntToStr(price)}</>
  const ButtonLabel = () =>
    isBuying ? (
      <>
        Buying <Loader />
      </>
    ) : (
      <>
        Buy for {amount} {computer.getChain()}
      </>
    )

  return (
    <>
      <Separator className="my-4" />
      {priceError ? (
        <InlineAlert variant="error" className="mb-3">
          {priceError}
        </InlineAlert>
      ) : null}
      <Button type="button" onClick={onClick} disabled={isBuying || Boolean(priceError)}>
        <ButtonLabel />
      </Button>
    </>
  )
}

function BoughtNft(id: string) {
  return (
    <>
      <div className="p-4 md:p-5">
        <p className="text-muted-foreground">
          You bought this NFT{' '}
          <Link
            to={`/objects/${id}`}
            className="font-medium text-primary hover:underline"
            onClick={() => {
              Modal.hideModal(modalId)
            }}
          >
            nft
          </Link>
        </p>
      </div>
      <div className="flex items-center border-t border-border p-4 md:p-5">
        <Button type="button" onClick={() => Modal.hideModal(modalId)}>
          Close
        </Button>
      </div>
    </>
  )
}

function NewNFT() {
  return (
    <>
      <div className="p-4 md:p-5">
        <p className="text-muted-foreground">Congratulations! You minted an nft.</p>
      </div>
      <div className="flex items-center border-t border-border p-4 md:p-5">
        <Button type="button" onClick={() => Modal.hideModal('new-modal')}>
          Close
        </Button>
      </div>
    </>
  )
}

function NftView() {
  const location = useLocation()
  const params = useParams()
  const navigate = useNavigate()
  const [id] = useState(params.id || '')
  const computer = useContext(ComputerContext)
  const [nft, setNft] = useState<SmartContract<typeof NFT> | null>(null)
  const [functionResult, setFunctionResult] = useState<string>('')
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const isNew = location.state?.isNew || false

  useEffect(() => {
    const fetch = async () => {
      try {
        setLoadError(null)
        const latesRev = await computer.latest(id)
        const synced = await computer.sync<typeof NFT>(latesRev)
        setNft(synced)
      } catch (err) {
        if (err instanceof Error) console.log(err.stack)
        setLoadError('Not a valid NFT rev')
      } finally {
        setIsLoading(false)
      }
    }
    fetch()
  }, [computer, id, location, navigate])

  useEffect(() => {
    if (nft && isNew) {
      Modal.showModal('new-modal')
    }
  }, [nft, isNew])

  if (isLoading) {
    return (
      <Card className="mb-4 animate-pulse">
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-96 rounded-l-lg bg-muted lg:col-span-2"></div>
          <div className="px-4 py-4 lg:col-span-1 lg:pr-4">
            <div className="mb-1 h-10 w-3/4 rounded bg-muted"></div>
            <div className="mb-3 h-6 w-1/2 rounded bg-muted"></div>
            <div className="mb-4 h-5 w-2/3 rounded bg-muted"></div>
            <Separator className="my-4" />
            <div className="flex flex-row items-center">
              <div className="h-10 flex-1 rounded-lg bg-muted"></div>
              <div className="ml-3 h-10 w-32 rounded-lg bg-muted"></div>
            </div>
          </div>
        </div>
      </Card>
    )
  }

  if (!nft) {
    return (
      <InlineAlert variant="error" title="NFT not found">
        {loadError || 'Not a valid NFT rev'}
      </InlineAlert>
    )
  }

  return (
    <Card className="mb-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <img
            className="h-auto w-full max-w-full rounded-l-lg"
            src={nft.url}
            alt="Image Preview"
            crossOrigin="anonymous"
          />
        </div>
        <div className="px-4 py-4 lg:col-span-1 lg:pr-4">
          <h2 className="mb-1 text-4xl font-bold text-foreground">{nft.name}</h2>
          <p className="text-lg font-normal text-muted-foreground lg:text-xl">By {nft.artist}</p>

          <ShowOwner computer={computer} nft={nft}></ShowOwner>

          {isMine(computer, nft) && !isListed(nft) && <List computer={computer} nft={nft} />}
          {isMine(computer, nft) && isListed(nft) && <UnList nft={nft} />}
          {!isMine(computer, nft) && isListed(nft) && (
            <Buy computer={computer} nft={nft} setFunctionResult={setFunctionResult} />
          )}
        </div>
      </div>

      <Modal.Component
        title={'Success'}
        content={BoughtNft}
        contentData={functionResult}
        id={modalId}
      />

      <Modal.Component title={'Success'} content={NewNFT} id={'new-modal'} />
    </Card>
  )
}

export { NftView, List, Buy }
