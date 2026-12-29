import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react'
import { Computer } from '@bitcoin-computer/lib'
import { networks, Psbt } from '@bitcoin-computer/nakamotojs'
import type { AppConfig } from './app-config'
import { broadcastTx } from './broadcast'
import { WalletClient } from './client'
import {
  clearStoredConnection,
  connectionFrom,
  readStoredConnection,
  writeStoredConnection,
} from './connection'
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

function waitForFrame(iframeRef: RefObject<HTMLIFrameElement | null>, client: WalletClient) {
  return new Promise<void>((resolve, reject) => {
    const started = Date.now()
    const wait = () => {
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
  const [address, setAddress] = useState<string | undefined>(
    () => readStoredConnection(config.CHAIN, config.NETWORK)?.address,
  )
  const [publicKey, setPublicKey] = useState<string | undefined>(
    () => readStoredConnection(config.CHAIN, config.NETWORK)?.publicKey,
  )
  const ready = useRef<Promise<void> | null>(null)
  const generation = useRef(0)

  const closeDrawer = useCallback(() => {
    generation.current += 1
    client.cancel()
    setOpen(false)
  }, [client])

  useEffect(() => {
    window.addEventListener('message', client.handleMessage)
    return () => {
      window.removeEventListener('message', client.handleMessage)
    }
  }, [client])

  useEffect(() => {
    const frame = iframeRef.current
    if (frame) client.attach(frame)
  }, [client])

  // The stored pair is only dropped when the drawer says it no longer belongs to the wallet.
  // The app sends its pair, and the drawer answers only whether it matches.
  const checkStored = useCallback(async () => {
    const stored = readStoredConnection(config.CHAIN, config.NETWORK)
    if (!stored) return
    try {
      const result = (await client.request('checkConnection', stored)) as { matches?: unknown }
      if (result?.matches !== false) return
      const now = readStoredConnection(config.CHAIN, config.NETWORK)
      if (!now || now.address !== stored.address || now.publicKey !== stored.publicKey) return
      clearStoredConnection()
      setAddress(undefined)
      setPublicKey(undefined)
    } catch {
      // The drawer closed or did not answer. The stored pair stays as it is.
    }
  }, [client, config.CHAIN, config.NETWORK])

  useEffect(() => {
    void checkStored()
  }, [checkStored])

  useEffect(() => {
    client.onVaultChanged = () => void checkStored()
    return () => {
      client.onVaultChanged = null
    }
  }, [client, checkStored])

  const ensureOpen = useCallback(() => {
    const ticket = generation.current + 1
    generation.current = ticket
    setOpen(true)
    if (!ready.current) {
      const pending = waitForFrame(iframeRef, client).then(
        () => undefined,
        (error: unknown) => {
          ready.current = null
          throw error
        },
      )
      ready.current = pending
    }
    const frameReady = ready.current
    return frameReady.then(
      () =>
        new Promise<void>((resolve, reject) => {
          requestAnimationFrame(() => {
            if (generation.current !== ticket) reject(new Error(CLOSED))
            else resolve()
          })
        }),
    )
  }, [client])

  const remember = useCallback(
    (next: AddressResult) => {
      const connection = connectionFrom(next, config.CHAIN, config.NETWORK)
      if (!connection) throw new Error('The wallet returned no address.')
      writeStoredConnection(connection, config.CHAIN, config.NETWORK)
      setAddress(connection.address)
      setPublicKey(connection.publicKey)
    },
    [config.CHAIN, config.NETWORK],
  )

  const connect = useCallback(async () => {
    try {
      await ensureOpen()
      const result = (await client.request('getAddresses')) as AddressResult
      remember(result)
    } catch (error) {
      if (!(error instanceof Error) || error.message !== CLOSED) throw error
    } finally {
      closeDrawer()
    }
  }, [client, closeDrawer, ensureOpen, remember])

  const disconnect = useCallback(async () => {
    try {
      if (open) {
        await ensureOpen()
        await client.request('disconnect')
      }
    } catch {
      // The drawer may already be gone. The app still forgets the address.
    }
    clearStoredConnection()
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
      } catch (error) {
        if (error instanceof Error && error.message === 'No inputs for this address.') {
          clearStoredConnection()
          setAddress(undefined)
          setPublicKey(undefined)
        }
        throw error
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
        </div>
      ) : null}
      {/* Stays mounted for this page. Hiding it does not reload /drawer or drop the unlock. */}
      <iframe
        ref={iframeRef}
        title="Wallet"
        src={client.drawerUrl()}
        aria-hidden={open ? undefined : true}
        className={
          open
            ? 'fixed inset-y-0 right-0 z-50 h-full w-full max-w-md border-0 bg-white'
            : 'pointer-events-none fixed top-0 left-0 h-px w-px overflow-hidden opacity-0'
        }
      />
    </WalletSessionContext.Provider>
  )
}

function inputIndexes(psbtBase64: string, chain: string, networkName: string): number[] {
  initPsbtEcc()
  const network = networks.getNetwork(chain, networkName)
  const psbt = Psbt.fromBase64(psbtBase64, { network })
  return psbt.txInputs.map((_input, index) => index)
}
