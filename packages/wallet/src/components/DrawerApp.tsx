import { useEffect, useRef, useState } from 'react'
import {
  finalizePsbt,
  initPsbtEcc,
  sameUnsignedTransaction,
  type EffectView,
  type EncodeBuild,
} from '@bitcoin-computer/components'
import { networks, Psbt } from '@bitcoin-computer/nakamotojs'
import { Gate } from './Gate'
import { ConfirmationCard } from './ConfirmationCard'
import type { Keystore, Session } from '../keystore'
import type { WalletConfig } from '../wallet-env'
import { DrawerController } from '../provider/controller'
import { describeTransaction } from '../provider/decode'
import { loadPrevout, prevoutAt } from '../provider/prevout'
import { signerFromMnemonic, signListedInputs } from '../provider/sign'
import { FRAME_CHANNEL, type FrameResponse } from '../frame/protocol'

function txidOf(hash: Buffer): string {
  return Buffer.from(hash).reverse().toString('hex')
}

async function askFrame(
  frame: Window,
  build: EncodeBuild,
  psbt: string,
  config: WalletConfig,
): Promise<EffectView> {
  const id = crypto.randomUUID()
  const network = networks.getNetwork(config.chain, config.network)
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMessage)
      reject(new Error('The transaction builder did not answer.'))
    }, 30000)
    function onMessage(event: MessageEvent) {
      if (event.source !== frame) return
      const data = event.data as FrameResponse | undefined
      if (!data || data.channel !== FRAME_CHANNEL || data.id !== id) return
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      if (data.error) {
        reject(new Error(data.error.message))
        return
      }
      if (!data.txHex || !sameUnsignedTransaction(psbt, data.txHex, network)) {
        reject(new Error('The built transaction does not match the PSBT.'))
        return
      }
      resolve(data.effect ?? {})
    }
    window.addEventListener('message', onMessage)
    frame.postMessage({ channel: FRAME_CHANNEL, id, build }, '*')
  })
}

function DrawerHost({ config, session }: { config: WalletConfig; session: Session }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const controllerRef = useRef<DrawerController | null>(null)
  if (controllerRef.current === null) {
    controllerRef.current = new DrawerController({
      frameAncestors: config.frameAncestors,
      address: session.address,
      publicKey: session.publicKey,
      parent: window.parent,
      reply: (origin, body) => window.parent.postMessage(body, origin),
      onChange: () => setTick((value) => value + 1),
      describe: async (psbt) => {
        initPsbtEcc()
        const network = networks.getNetwork(config.chain, config.network)
        const parsed = Psbt.fromBase64(psbt, { network })
        const prevouts = []
        for (const input of parsed.txInputs) {
          const tx = await loadPrevout(config, txidOf(input.hash))
          prevouts.push(prevoutAt(tx, input.index))
        }
        return describeTransaction(psbt, config.chain, config.network, prevouts)
      },
      verifyBuild: async (build, psbt) => {
        const frame = frameRef.current?.contentWindow
        if (!frame) throw new Error('The transaction builder is not ready.')
        return askFrame(frame, build, psbt, config)
      },
      sign: async (psbt, indexes, previous) => {
        const signer = signerFromMnemonic(
          session.computer.getMnemonic(),
          config.chain,
          config.network,
          session.computer.getPassphrase(),
        )
        return signListedInputs({ psbt, indexes, signer, network: signer.network, previous })
      },
      broadcast: async (signedPsbt) => {
        const network = networks.getNetwork(config.chain, config.network)
        const raw = finalizePsbt(signedPsbt, network)
        const root = config.nodeUrl.replace(/\/$/, '')
        const response = await fetch(`${root}/v1/${config.chain}/${config.network}/tx/post`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ hex: raw.hex }),
        })
        if (!response.ok) throw new Error(`Broadcast failed (${response.status}).`)
        const body = (await response.json()) as unknown
        if (typeof body === 'string') return body
        throw new Error('The node did not return a transaction id.')
      },
    })
  }
  const controller = controllerRef.current

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      void controller.onParentMessage(event)
    }
    window.addEventListener('message', onMessage)
    return () => {
      window.removeEventListener('message', onMessage)
      controller.close()
    }
  }, [controller])

  return (
    <div className="p-4 mx-auto max-w-lg min-h-screen dark:bg-gray-800">
      <h2 className="text-2xl mb-4 font-bold dark:text-white">Wallet</h2>
      <iframe
        ref={frameRef}
        title="Transaction builder"
        sandbox="allow-scripts"
        src={`${config.walletOrigin}/frame.html`}
        className="hidden"
      />
      {controller.card ? (
        <ConfirmationCard
          effect={controller.card.effect}
          view={controller.card}
          busy={busy}
          onDecline={() => controller.decline()}
          onConfirm={() => {
            setBusy(true)
            void controller.confirm().finally(() => setBusy(false))
          }}
        />
      ) : (
        <p className="text-sm text-gray-500 dark:text-gray-400">Waiting for a request.</p>
      )}
    </div>
  )
}

export function DrawerApp({
  config,
  keystore,
  locked,
  session,
  onUnlocked,
}: {
  config: WalletConfig
  keystore: Keystore
  locked: boolean
  session: Session | null
  onUnlocked: (session: Session) => void
}) {
  if (!session) {
    return <Gate config={config} keystore={keystore} locked={locked} onUnlocked={onUnlocked} />
  }
  return <DrawerHost config={config} session={session} />
}
