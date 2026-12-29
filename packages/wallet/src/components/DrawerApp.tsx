import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  finalizePsbt,
  initPsbtEcc,
  originAllowed,
  parentOrigins,
  PROVIDER_CHANNEL,
  psbtCoversUnfunded,
  userFacingError,
  type EffectView,
  type EncodeBuild,
} from '@bitcoin-computer/components'
import { address as addressLib, networks, Psbt } from '@bitcoin-computer/nakamotojs'
import { Gate } from './Gate'
import { ConfirmationCard } from './ConfirmationCard'
import { VAULT_CHANNEL, type Keystore, type Session } from '../keystore'
import type { WalletConfig } from '../wallet-env'
import { DrawerController } from '../provider/controller'
import { createParentInbox, type ParentInbox } from '../provider/inbox'
import { describeTransaction } from '../provider/decode'
import { loadPrevout, prevoutAt, prevoutsForInputs } from '../provider/prevout'
import { signerFromMnemonic, signListedInputs } from '../provider/sign'
import { FRAME_CHANNEL, type FrameResponse } from '../frame/protocol'

async function askFrame(
  frame: Window,
  build: EncodeBuild,
  psbt: string,
  config: WalletConfig,
  walletAddress: string,
): Promise<EffectView> {
  const id = crypto.randomUUID()
  const network = networks.getNetwork(config.chain, config.network)
  const walletScript = addressLib.toOutputScript(walletAddress, network)
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      window.removeEventListener('message', onMessage)
      reject(new Error('The transaction builder did not answer.'))
    }, 30000)
    async function onMessage(event: MessageEvent) {
      if (event.origin !== 'null' || event.source !== frame) return
      const data = event.data as FrameResponse | undefined
      if (!data || data.channel !== FRAME_CHANNEL || data.id !== id) return
      window.clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      try {
        if (data.error) throw new Error(data.error.message)
        if (!data.txHex) throw new Error('The built transaction does not match the PSBT.')
        const plan = psbtCoversUnfunded(psbt, data.txHex, network)
        if (!plan.ok) throw new Error('The built transaction does not match the PSBT.')
        for (const output of plan.extraOutputs) {
          if (!output.script.equals(walletScript)) {
            throw new Error('The built transaction does not match the PSBT.')
          }
        }
        for (const input of plan.extraInputs) {
          const prev = await loadPrevout(config, input.txid)
          const out = prevoutAt(prev, input.vout)
          if (!Buffer.from(out.script, 'hex').equals(walletScript)) {
            throw new Error('The built transaction does not match the PSBT.')
          }
        }
        resolve(data.effect ?? {})
      } catch (error) {
        reject(error instanceof Error ? error : new Error('The built transaction does not match the PSBT.'))
      }
    }
    window.addEventListener('message', onMessage)
    frame.postMessage({ channel: FRAME_CHANNEL, id, build: { ...build, fund: false } }, '*')
  })
}

function readyTargets(frameAncestors: string): string[] {
  const origins = parentOrigins(frameAncestors)
  let referrer = ''
  try {
    referrer = document.referrer ? new URL(document.referrer).origin : ''
  } catch {
    referrer = ''
  }
  if (referrer && origins.includes(referrer)) return [referrer]
  return origins
}

function postToParent(frameAncestors: string, body: Record<string, unknown>) {
  if (window.parent === window) return
  for (const origin of readyTargets(frameAncestors)) {
    window.parent.postMessage(body, origin)
  }
}

function DrawerHost({
  config,
  session,
  onLock,
  inbox,
}: {
  config: WalletConfig
  session: Session
  onLock: () => void
  inbox: ParentInbox
}) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const resolveFrame = useRef<((frame: Window) => void) | null>(null)
  const frameReady = useRef<Promise<Window> | null>(null)
  if (frameReady.current === null) {
    frameReady.current = new Promise((resolve) => {
      resolveFrame.current = resolve
    })
  }
  const [, setTick] = useState(0)
  const [busy, setBusy] = useState(false)
  const onLockRef = useRef(onLock)
  onLockRef.current = onLock
  const controllerRef = useRef<DrawerController | null>(null)
  if (controllerRef.current === null) {
    controllerRef.current = new DrawerController({
      frameAncestors: config.frameAncestors,
      address: session.address,
      publicKey: session.publicKey,
      parent: window.parent,
      onLock: () => onLockRef.current(),
      reply: (origin, body) => window.parent.postMessage(body, origin),
      onChange: () => setTick((value) => value + 1),
      describe: async (psbt) => {
        initPsbtEcc()
        const network = networks.getNetwork(config.chain, config.network)
        const parsed = Psbt.fromBase64(psbt, { network })
        const prevouts = await prevoutsForInputs(parsed.txInputs, (txid) => loadPrevout(config, txid))
        return describeTransaction(psbt, config.chain, config.network, prevouts)
      },
      verifyBuild: async (build, psbt) => {
        const ready = frameReady.current
        if (!ready) throw new Error('The transaction builder is not ready.')
        const frame = await Promise.race([
          ready,
          new Promise<Window>((_resolve, reject) => {
            window.setTimeout(() => reject(new Error('The transaction builder is not ready.')), 30000)
          }),
        ])
        return askFrame(frame, build, psbt, config, session.address)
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
        let response: Response
        try {
          response = await fetch(`${root}/v1/${config.chain}/${config.network}/tx/post`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ hex: raw.hex }),
          })
        } catch (error) {
          throw new Error(userFacingError(error, 'Broadcast failed.', root))
        }
        if (!response.ok) throw new Error(`Broadcast failed (${response.status}).`)
        const body = (await response.json()) as unknown
        if (typeof body === 'string') return body
        throw new Error('The node did not return a transaction id.')
      },
    })
  }
  const controller = controllerRef.current

  useLayoutEffect(() => {
    const onFrame = (event: MessageEvent) => {
      if (event.origin !== 'null') return
      const frame = frameRef.current?.contentWindow
      if (!frame || event.source !== frame) return
      const data = event.data as { channel?: string; ready?: boolean } | null
      if (!data || data.channel !== FRAME_CHANNEL || data.ready !== true) return
      resolveFrame.current?.(frame)
    }
    window.addEventListener('message', onFrame)
    return () => window.removeEventListener('message', onFrame)
  }, [])

  useEffect(() => {
    inbox.bind((event) => {
      void controller.onParentMessage(event)
    })
    postToParent(config.frameAncestors, { channel: PROVIDER_CHANNEL, ready: true })
    return () => {
      inbox.bind(null)
      postToParent(config.frameAncestors, { channel: PROVIDER_CHANNEL, ready: false })
    }
  }, [controller, config.frameAncestors, inbox])

  return (
    <div className="p-4 mx-auto max-w-lg min-h-screen dark:bg-gray-800">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-2xl font-bold dark:text-white">Wallet</h2>
        <button
          type="button"
          onClick={() => {
            controller.close()
            onLock()
          }}
          className="text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5 dark:bg-gray-800 dark:text-white dark:border-gray-600"
        >
          Lock
        </button>
      </div>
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
      ) : controller.hasRequest ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-500 dark:text-gray-400">A request is being prepared.</p>
          <button
            type="button"
            className="text-gray-900 bg-white border border-gray-300 font-medium rounded-lg text-sm px-5 py-2.5"
            onClick={() => controller.decline()}
          >
            Cancel
          </button>
        </div>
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
  onLock,
}: {
  config: WalletConfig
  keystore: Keystore
  locked: boolean
  session: Session | null
  onUnlocked: (session: Session) => void
  onLock: () => void
}) {
  const inboxRef = useRef<ParentInbox | null>(null)
  if (inboxRef.current === null) inboxRef.current = createParentInbox()
  const inbox = inboxRef.current
  const sessionRef = useRef(session)
  sessionRef.current = session

  useEffect(() => {
    // checkConnection is answered here, locked or not, from the vault record's public
    // address and public key. The reply says only whether the app's pair matches.
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return
      const data = event.data as {
        channel?: string
        id?: unknown
        method?: unknown
        params?: { address?: unknown; publicKey?: unknown }
      } | null
      if (!data || data.channel !== PROVIDER_CHANNEL) return
      if (data.method === 'checkConnection') {
        if (!originAllowed(event.origin, config.frameAncestors)) return
        if (typeof data.id !== 'string') return
        const id = data.id
        const origin = event.origin
        const asked = data.params
        void keystore.read().then(
          (record) => {
            const matches =
              !!record &&
              !!asked &&
              asked.address === record.address &&
              asked.publicKey === record.publicKey
            window.parent.postMessage(
              { channel: PROVIDER_CHANNEL, id, result: { matches } },
              origin,
            )
          },
          () => {
            // The vault could not be read. No answer, so the app keeps its stored pair.
          },
        )
        return
      }
      // Answer a disconnect while locked here. Queueing it would lock the next unlock.
      if (data.method === 'disconnect') {
        if (!originAllowed(event.origin, config.frameAncestors)) return
        if (typeof data.id !== 'string' || data.id.length === 0) return
        if (!sessionRef.current) {
          window.parent.postMessage(
            { channel: PROVIDER_CHANNEL, id: data.id, result: { ok: true } },
            event.origin,
          )
          return
        }
      }
      inbox.push(event)
    }
    window.addEventListener('message', onMessage)
    // Lets a check sent before this listener was ready be sent again, also while locked.
    postToParent(config.frameAncestors, { channel: PROVIDER_CHANNEL, ready: true })
    return () => window.removeEventListener('message', onMessage)
  }, [inbox, keystore, config.frameAncestors])

  // The wallet page may forget, create, or restore the wallet while this drawer stays
  // mounted. Tell the app to check its stored pair, and lock a session of another wallet.
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const channel = new BroadcastChannel(VAULT_CHANNEL)
    channel.onmessage = () => {
      postToParent(config.frameAncestors, { channel: PROVIDER_CHANNEL, vaultChanged: true })
      if (!session) return
      void keystore.read().then((record) => {
        if (
          !record ||
          record.address !== session.address ||
          record.publicKey !== session.publicKey
        ) {
          onLock()
        }
      })
    }
    return () => channel.close()
  }, [config.frameAncestors, keystore, session, onLock])

  if (!session) {
    return <Gate config={config} keystore={keystore} locked={locked} onUnlocked={onUnlocked} />
  }
  return <DrawerHost config={config} session={session} onLock={onLock} inbox={inbox} />
}
