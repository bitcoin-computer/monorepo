import { initFlowbite } from 'flowbite'
import { useCallback, useContext, useEffect, useState } from 'react'
import { strToBigInt, UtilsContext, ComputerContext, userFacingError } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { assertNotListed, loadList } from '@bitcoin-computer/sdn-screen/browser'
import { HiRefresh } from 'react-icons/hi'
import TransactionTable from './TransactionTable'
import { TableTxs } from '../types/common'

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
      <h4 className="mb-4 text-2xl font-bold dark:text-white">
        Recently Sent
        <HiRefresh
          onClick={updateTxs}
          className="w-4 h-4 ml-2 inline cursor-pointer dark:text-gray-400 hover:text-slate-700 dark:hover:text-slate-100"
        />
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

  useEffect(() => {
    initFlowbite()
  }, [])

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
      <h2 className="mb-8 text-4xl font-bold dark:text-white">{`Send ${computer.getChain()}`}</h2>

      <form className="max-w-lg">
        <div className="mb-5">
          <label
            htmlFor="to"
            className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
          >
            To Address
          </label>
          <input
            value={to}
            onChange={(e) => {
              setTo(e.target.value)
              if (formError) setFormError(null)
            }}
            type="text"
            id="to"
            className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500"
            required
          />
        </div>
        <div className="mb-5">
          <label
            htmlFor="amount"
            className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
          >
            {`Amount (in ${computer.getChain()})`}
          </label>
          <input
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value)
              if (formError) setFormError(null)
            }}
            id="amount"
            className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500"
            required
          />
        </div>
        <div className="mb-5">
          <label
            htmlFor="fee"
            className="block mb-2 text-sm font-medium text-gray-900 dark:text-white"
          >
            Fee (satoshi per byte)
          </label>
          <input
            value={fee}
            onChange={(e) => {
              setFee(e.target.value)
              if (formError) setFormError(null)
            }}
            id="fee"
            className="bg-gray-50 border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5 dark:bg-gray-700 dark:border-gray-600 dark:placeholder-gray-400 dark:text-white dark:focus:ring-blue-500 dark:focus:border-blue-500"
            required
          />
        </div>
        {formError ? (
          <p className="mb-3 text-sm text-red-600 dark:text-red-400" role="alert">
            {formError}
          </p>
        ) : null}
        <button
          type="submit"
          onClick={transfer}
          className="mt-4 text-white bg-blue-700 hover:bg-blue-800 focus:ring-4 focus:outline-none focus:ring-blue-300 font-medium rounded-lg text-sm w-full sm:w-auto px-5 py-2.5 text-center dark:bg-blue-600 dark:hover:bg-blue-700 dark:focus:ring-blue-800"
        >
          Send
        </button>
      </form>
    </>
  )
}

export const Send = () => {
  const computer = useContext(ComputerContext)

  return (
    <>
      <SendForm computer={computer} />
      <hr className="h-px my-12 bg-gray-200 border-0 dark:bg-gray-700" />
      <SentTransactions computer={computer} />
    </>
  )
}
