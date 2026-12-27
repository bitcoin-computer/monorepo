import { useContext, useRef, useState } from 'react'
import { strToBigInt, UtilsContext, ComputerContext, userFacingError } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { assertNotListed, loadList } from '@bitcoin-computer/sdn-screen/browser'
import { Link } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { chainName, networkName, requestBalanceRefresh } from './format'
import { NetworkNote } from './NetworkBadge'
import { PageHeader } from './PageHeader'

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

type PendingSend = {
  to: string
  amount: string
  fee: number
}

export function SendForm({ computer }: { computer: Computer }) {
  const [to, setTo] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [fee, setFee] = useState<string>('2')
  const [showFee, setShowFee] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingSend | null>(null)
  const [busy, setBusy] = useState(false)
  const [sentTx, setSentTx] = useState<string | null>(null)
  const sending = useRef(false)
  const { toast } = UtilsContext.useUtilsComponents()
  const chain = computer.getChain()
  const network = computer.getNetwork()

  const review = async (event: React.MouseEvent<HTMLElement>) => {
    event.preventDefault()
    setFormError(null)
    setSentTx(null)
    if (!to.trim()) {
      setFormError('Enter a recipient address')
      return
    }
    if (!amount.trim()) {
      setFormError('Enter an amount')
      return
    }
    let sats: bigint
    try {
      sats = strToBigInt(amount.trim())
    } catch {
      setFormError('Enter an amount')
      return
    }
    if (sats <= 0n) {
      setFormError('Enter an amount greater than 0')
      return
    }
    // setFee stores the rate on this page's computer before send, so a bad rate would stick.
    const satPerByte = readSatPerByte(fee)
    if (satPerByte === 'invalid') {
      setShowFee(true)
      setFormError('Enter a fee greater than 0')
      return
    }
    if (satPerByte === 'high') {
      setShowFee(true)
      setFormError(`Enter a fee of at most ${MAX_SAT_PER_BYTE} satoshis per byte`)
      return
    }
    if (network === 'mainnet') {
      try {
        await loadList(import.meta.env.VITE_SDN_LIST_URL || '/sdn-list.json')
        assertNotListed(to.trim(), chain)
      } catch (err) {
        setFormError(err instanceof Error ? err.message : 'Address screening failed')
        return
      }
    }
    setPending({ to: to.trim(), amount: amount.trim(), fee: satPerByte })
  }

  const confirmSend = async () => {
    if (!pending || sending.current) return
    sending.current = true
    setBusy(true)
    setFormError(null)
    computer.setFee(pending.fee)
    try {
      const txId = await computer.send(strToBigInt(pending.amount), pending.to)
      toast.success(`Sent ${pending.amount} ${chain}. Tx ${txId.slice(0, 10)}…`)
      setTo('')
      setAmount('')
      setPending(null)
      setSentTx(txId)
      requestBalanceRefresh()
    } catch (err) {
      const message = userFacingError(err, 'Something went wrong')
      setFormError(message)
      toast.error(message)
    } finally {
      sending.current = false
      setBusy(false)
    }
  }

  if (pending) {
    let own = false
    try {
      own = computer.getAddress() === pending.to
    } catch {
      own = false
    }
    return (
      <>
        <PageHeader
          title="Confirm send"
          description="Check the amount, recipient, and network. This payment cannot be reversed."
        />
        <div className="mb-4">
          <NetworkNote chain={chain} network={network} />
        </div>
        <section className="max-w-lg rounded-lg border border-border bg-card p-5" aria-label="Confirm send">
          <p className="text-3xl font-semibold tracking-tight text-foreground tabular-nums">
            {pending.amount} {chain}
          </p>
          <dl className="mt-4 divide-y divide-border">
            <div className="grid gap-1 py-3">
              <dt className="text-xs text-muted-foreground">To</dt>
              <dd className="font-mono text-sm break-all text-foreground">{pending.to}</dd>
            </div>
            <div className="grid gap-1 py-3">
              <dt className="text-xs text-muted-foreground">Network</dt>
              <dd className="text-sm text-foreground">
                {chainName(chain)} {networkName(network).toLowerCase()}
              </dd>
            </div>
            <div className="grid gap-1 py-3">
              <dt className="text-xs text-muted-foreground">Fee rate</dt>
              <dd className="text-sm text-foreground">{pending.fee} satoshis per byte</dd>
            </div>
          </dl>
          {own ? (
            <p className="text-sm text-[var(--bc-status-warning-text)]">This is your own address.</p>
          ) : null}
          {formError ? (
            <p className="mt-3 text-sm text-destructive" role="alert">
              {formError}
            </p>
          ) : null}
          <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setPending(null)
                setFormError(null)
              }}
            >
              Back
            </Button>
            <Button type="button" disabled={busy} onClick={() => void confirmSend()}>
              {busy ? 'Sending…' : 'Confirm send'}
            </Button>
          </div>
        </section>
      </>
    )
  }

  return (
    <>
      <PageHeader
        title={`Send ${chain}`}
        description={`Send ${chainName(chain)} on ${networkName(network).toLowerCase()}. You review the payment before it is sent.`}
      />
      <div className="mb-6 max-w-lg">
        <NetworkNote chain={chain} network={network} />
      </div>
      <form className="max-w-lg">
        <div className="mb-5">
          <Label htmlFor="to" className="mb-2">
            Recipient address
          </Label>
          <Input
            value={to}
            onChange={(event) => {
              setTo(event.target.value)
              if (formError) setFormError(null)
            }}
            type="text"
            id="to"
            autoComplete="off"
            spellCheck={false}
            placeholder="Address"
            required
          />
        </div>
        <div className="mb-5">
          <Label htmlFor="amount" className="mb-2">
            Amount
          </Label>
          <Input
            value={amount}
            onChange={(event) => {
              setAmount(event.target.value)
              if (formError) setFormError(null)
            }}
            id="amount"
            inputMode="decimal"
            placeholder="0.00"
            aria-describedby="amount-unit"
            required
          />
          <p id="amount-unit" className="mt-1 text-xs text-muted-foreground">
            In {chain}.
          </p>
        </div>
        <div className="mb-5">
          <div className="flex items-center justify-between gap-3">
            <Button type="button" variant="ghost" className="px-0" onClick={() => setShowFee((open) => !open)}>
              Fee rate
            </Button>
            <span className="text-sm text-muted-foreground">{fee} sat/vB</span>
          </div>
          {showFee ? (
            <div className="mt-2">
              <Label htmlFor="fee" className="mb-2">
                Fee (satoshi per byte)
              </Label>
              <Input
                value={fee}
                onChange={(event) => {
                  setFee(event.target.value)
                  if (formError) setFormError(null)
                }}
                id="fee"
                inputMode="decimal"
                required
              />
              <p className="mt-1 text-xs text-muted-foreground">
                The default of 2 satoshis per byte is enough most of the time. Raise it only when a
                payment is stuck.
              </p>
            </div>
          ) : null}
        </div>
        {formError ? (
          <p className="mb-3 text-sm text-destructive" role="alert">
            {formError}
          </p>
        ) : null}
        <Button type="submit" onClick={review} className="mt-2 w-full sm:w-auto">
          Send
        </Button>
      </form>
      {sentTx ? (
        <p className="mt-4 text-sm text-foreground">
          Sent.{' '}
          <Link to={`/transactions/${sentTx}`} className="font-medium text-primary hover:underline">
            View transaction
          </Link>
        </p>
      ) : null}
    </>
  )
}

export const Send = () => {
  const computer = useContext(ComputerContext)
  return <SendForm computer={computer} />
}
