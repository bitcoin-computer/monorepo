import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Computer } from '@bitcoin-computer/lib'
import { networks, Psbt } from '@bitcoin-computer/nakamotojs'
import type { AppConfig } from './app-config'
import { broadcastTx } from './broadcast'
import { WalletClient } from './client'
import { plainJson } from './PreSignView'
import { finalizePsbt, initPsbtEcc, txHexToPsbt } from './psbt'
import {
  CLOSED,
  type AddressResult,
  type EffectView,
  type EncodeBuild,
  type SignPsbtResult,
} from './protocol'

export type WalletSessionValue = {
  config: AppConfig
  connected: boolean
  address?: string
  publicKey?: string
  connect: () => Promise<void>
  disconnect: () => Promise<void>
  signPsbt: (params: {
    psbt: string
    signInputs?: number[]
    effect?: EffectView
    build?: EncodeBuild
    broadcast?: boolean
  }) => Promise<SignPsbtResult>
  /** Sign through the wallet, then broadcast from this app. Revisions come from the signed tx. */
  signAndBroadcast: (
    txHex: string,
    effect?: EffectView,
    build?: EncodeBuild,
  ) => Promise<{ txId: string; outRevs: string[] }>
}

const WalletSessionContext = createContext<WalletSessionValue | null>(null)

export function useWalletSession(): WalletSessionValue | null {
  return useContext(WalletSessionContext)
}

export function useWalletConnected(): boolean {
  return useWalletSession()?.connected ?? false
}

export function WalletSessionProvider({
  config,
  children,
}: {
  config: AppConfig
  children: ReactNode
}) {
  const clientRef = useRef<WalletClient | null>(null)
  if (clientRef.current === null || clientRef.current.walletOrigin !== config.WALLET_ORIGIN) {
    clientRef.current?.close()
    clientRef.current = new WalletClient({ walletOrigin: config.WALLET_ORIGIN })
  }
  const client = clientRef.current
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [open, setOpen] = useState(false)
  const [address, setAddress] = useState<string>()
  const [publicKey, setPublicKey] = useState<string>()
  const ready = useRef<Promise<void> | null>(null)
  const stopWait = useRef(false)

  useEffect(() => {
    window.addEventListener('message', client.handleMessage)
    return () => {
      stopWait.current = true
      window.removeEventListener('message', client.handleMessage)
    }
  }, [client])

  const ensureOpen = useCallback(() => {
    stopWait.current = false
    setOpen(true)
    if (!ready.current) {
      ready.current = new Promise((resolve, reject) => {
        const started = Date.now()
        const wait = () => {
          if (stopWait.current) {
            reject(new Error('The wallet was closed.'))
            return
          }
          const frame = iframeRef.current
          if (frame?.contentWindow) {
            client.attach(frame)
            resolve()
            return
          }
          if (Date.now() - started > 5000) {
            reject(new Error('The wallet did not open.'))
            return
          }
          requestAnimationFrame(wait)
        }
        requestAnimationFrame(wait)
      })
    }
    return ready.current
  }, [client])

  const closeDrawer = useCallback(() => {
    stopWait.current = true
    client.close()
    ready.current = null
    setOpen(false)
  }, [client])

  const connect = useCallback(async () => {
    try {
      await ensureOpen()
      const result = (await client.request('getAddresses')) as AddressResult
      if (!result?.address || !result.publicKey) throw new Error('The wallet returned no address.')
      setAddress(result.address)
      setPublicKey(result.publicKey)
    } catch (error) {
      if (!(error instanceof Error) || error.message !== CLOSED) throw error
    } finally {
      closeDrawer()
    }
  }, [client, closeDrawer, ensureOpen])

  const disconnect = useCallback(async () => {
    try {
      if (open) {
        await ensureOpen()
        await client.request('disconnect')
      }
    } catch {
      // The drawer may already be gone. The app still forgets the address.
    }
    setAddress(undefined)
    setPublicKey(undefined)
    closeDrawer()
  }, [client, closeDrawer, ensureOpen, open])

  const signPsbt = useCallback(
    async (params: {
      psbt: string
      signInputs?: number[]
      effect?: EffectView
      build?: EncodeBuild
      broadcast?: boolean
    }): Promise<SignPsbtResult> => {
      if (!address) throw new Error('Connect the wallet first.')
      await ensureOpen()
      try {
        const result = (await client.request('signPsbt', {
          psbt: params.psbt,
          signInputs: {
            [address]: params.signInputs ?? inputIndexes(params.psbt, config.CHAIN, config.NETWORK),
          },
          broadcast: params.broadcast === true,
          effect: params.effect === undefined ? undefined : plainJson(params.effect),
          build: params.build,
        })) as SignPsbtResult
        if (!result?.psbt) throw new Error('The wallet did not return a signed PSBT.')
        return result
      } finally {
        closeDrawer()
      }
    },
    [address, client, closeDrawer, config.CHAIN, config.NETWORK, ensureOpen],
  )

  const signAndBroadcast = useCallback(
    async (txHex: string, effect?: EffectView, build?: EncodeBuild) => {
      const network = networks.getNetwork(config.CHAIN, config.NETWORK)
      const psbt = txHexToPsbt(txHex, network)
      const signed = await signPsbt({ psbt, effect, build, broadcast: false })
      const raw = finalizePsbt(signed.psbt, network)
      const tx = Computer.txFromHex({ hex: raw.hex }) as { outRevs: string[] }
      const txId = await broadcastTx(config, raw.hex)
      return { txId, outRevs: tx.outRevs }
    },
    [config, signPsbt],
  )

  const value = useMemo<WalletSessionValue>(
    () => ({
      config,
      connected: Boolean(address && publicKey),
      address,
      publicKey,
      connect,
      disconnect,
      signPsbt,
      signAndBroadcast,
    }),
    [address, config, connect, disconnect, publicKey, signAndBroadcast, signPsbt],
  )

  return (
    <WalletSessionContext.Provider value={value}>
      {children}
      {open ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40">
          <button
            type="button"
            aria-label="Close wallet"
            className="absolute inset-0 cursor-default"
            onClick={closeDrawer}
          />
          <iframe
            ref={iframeRef}
            title="Wallet"
            src={client.drawerUrl()}
            className="relative z-10 h-full w-full max-w-md border-0 bg-white"
          />
        </div>
      ) : null}
    </WalletSessionContext.Provider>
  )
}

function inputIndexes(psbtBase64: string, chain: string, networkName: string): number[] {
  initPsbtEcc()
  const network = networks.getNetwork(chain, networkName)
  const psbt = Psbt.fromBase64(psbtBase64, { network })
  return psbt.txInputs.map((_input, index) => index)
}
