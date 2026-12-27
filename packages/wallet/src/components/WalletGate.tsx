import { useEffect, useState } from 'react'
import { Auth } from '@bitcoin-computer/components'
import { Computer } from '@bitcoin-computer/lib'
import { assertNotListed, loadList } from '@bitcoin-computer/sdn-screen/browser'
import { Button } from '@/components/ui/button'

const LISTED = 'This wallet address is on the OFAC SDN list. Use of this wallet is blocked.'

function blockMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : 'Address screening failed'
  return text.includes('address is listed') ? LISTED : text
}

/** Mainnet only. The same check as send: a listed wallet address cannot be used. */
export function WalletGate({
  computer,
  children,
}: {
  computer: Computer
  children: React.ReactNode
}) {
  const mainnet = computer.getNetwork() === 'mainnet'
  const [state, setState] = useState<'checking' | 'open' | 'blocked'>(mainnet ? 'checking' : 'open')
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!mainnet) return
    let cancelled = false
    ;(async () => {
      try {
        await loadList(import.meta.env.VITE_SDN_LIST_URL || '/sdn-list.json')
        assertNotListed(computer.getAddress(), computer.getChain())
        if (!cancelled) setState('open')
      } catch (err) {
        if (cancelled) return
        setMessage(blockMessage(err))
        setState('blocked')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [computer, mainnet])

  if (state === 'checking') {
    return (
      <div className="bc-canvas flex min-h-screen items-center justify-center px-6">
        <p className="bc-panel max-w-md px-5 py-4 text-sm leading-5 text-muted-foreground">
          Checking this wallet against the OFAC SDN list.
        </p>
      </div>
    )
  }
  if (state === 'blocked') {
    return (
      <div
        role="alert"
        className="bc-canvas flex min-h-screen items-center justify-center px-6 text-foreground"
      >
        <div className="bc-panel w-full max-w-md space-y-4 p-6">
          <h1 className="text-2xl leading-8 font-bold tracking-[-0.01em]">Wallet blocked</h1>
          <p className="text-sm leading-5">{message}</p>
          <Button type="button" variant="outline" onClick={() => Auth.logout()}>
            Log out
          </Button>
        </div>
      </div>
    )
  }
  return children
}
