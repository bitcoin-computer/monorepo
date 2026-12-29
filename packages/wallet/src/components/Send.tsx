import { useCallback, useContext, useEffect, useState } from 'react'
import { strToBigInt, UtilsContext, ComputerContext, userFacingError } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { assertNotListed, loadList } from '@bitcoin-computer/sdn-screen/browser'
import { RefreshCw } from 'lucide-react'
import TransactionTable from './TransactionTable'
import { TableTxs } from '../types/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Separator } from '@/components/ui/separator'

// A typed rate is satoshis per byte. 10000 is already far above a normal
// LTC or congested BTC rate, and it stops one extra zero from pricing a coin-sized fee.
const MAX_SAT_PER_BYTE = 10000

// Number('1e3') is 1000 and Number('0x10') is 16, so only a plain decimal counts.
function readSatPerByte(value: string): number | 'invalid' | 'high' {
  const text = value.trim()
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text)) return 'invalid'
  const rate = Number(text)
  if (!Number.isFinite(rate) || rate <= 0) return 'invalid'
  if (rate > MAX_SAT_PER_BYTE) return 'high'
  return rate
}

export function SentTransactions({ computer }: { computer: Computer }) {
  const [txs, setTxs] = useState<TableTxs>({ sentTxs: [], receivedTxs: [] })

  const updateTxs = useCallback(async () => {
    try {
      setTxs(await computer.listTxs())
    } catch {
      setTxs({ sentTxs: [], receivedTxs: [] })
    }
  }, [computer])

  useEffect(() => {
    updateTxs()
  }, [updateTxs])

  return (
    <>
      <h4 className="mb-4 text-2xl font-bold text-foreground">
        Recently Sent
        <button type="button" onClick={updateTxs} className="ml-2 inline align-middle" aria-label="Refresh">
          <RefreshCw className="inline size-4 text-muted-foreground" />
        </button>
      </h4>
      <TransactionTable txs={txs.sentTxs} />
    </>
  )
}

export function SendForm({ computer }: { computer: Computer }) {
  const [to, setTo] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [fee, setFee] = useState<string>('2')
  const [formError, setFormError] = useState<string | null>(null)
  const { toast } = UtilsContext.useUtilsComponents()

  const transfer = async (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault()
    setFormError(null)
    if (!to.trim()) {
      setFormError('Enter a recipient address')
      return
    }
    if (!amount.trim()) {
      setFormError('Enter an amount')
      return
    }
    // setFee stores the rate on this page's computer before send, so a bad rate would stick.
    const satPerByte = readSatPerByte(fee)
    if (satPerByte === 'invalid') {
      setFormError('Enter a fee greater than 0')
      return
    }
    if (satPerByte === 'high') {
      setFormError(`Enter a fee of at most ${MAX_SAT_PER_BYTE} satoshis per byte`)
      return
    }
    if (computer.getNetwork() === 'mainnet') {
      try {
        await loadList(import.meta.env.VITE_SDN_LIST_URL || '/sdn-list.json')
        assertNotListed(to.trim(), computer.getChain())
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Address screening failed')
        return
      }
    }
    computer.setFee(satPerByte)
    try {
      const txId = await computer.send(strToBigInt(amount), to)
      toast.success(`Sent ${amount} ${computer.getChain()}. Tx ${txId.slice(0, 10)}…`)
      setTo('')
      setAmount('')
    } catch (err) {
      toast.error(userFacingError(err, 'Something went wrong'))
    }
  }

  return (
    <>
      <h2 className="mb-8 text-4xl font-bold text-foreground">{`Send ${computer.getChain()}`}</h2>

      <form className="max-w-lg">
        <div className="mb-5">
          <Label htmlFor="to" className="mb-2">
            To Address
          </Label>
          <Input
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              if (formError) setFormError(null)
            }}
            type="text"
            id="to"
            required
          />
        </div>
        <div className="mb-5">
          <Label htmlFor="amount" className="mb-2">
            {`Amount (in ${computer.getChain()})`}
          </Label>
          <Input
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
              if (formError) setFormError(null)
            }}
            id="amount"
            required
          />
        </div>
        <div className="mb-5">
          <Label htmlFor="fee" className="mb-2">
            Fee (satoshi per byte)
          </Label>
          <Input
            value={fee}
            onChange={(e) => {
              setFee(e.target.value)
              if (formError) setFormError(null)
            }}
            id="fee"
            required
          />
        </div>
        {formError ? (
          <p className="mb-3 text-sm text-destructive" role="alert">
            {formError}
          </p>
        ) : null}
        <Button type="submit" onClick={transfer} className="mt-4 w-full sm:w-auto">
          Send
        </Button>
      </form>
    </>
  )
}

export const Send = () => {
  const computer = useContext(ComputerContext)

  return (
    <>
      <SendForm computer={computer} />
      <Separator className="my-12" />
      <SentTransactions computer={computer} />
    </>
  )
}
