import {
  CLOSED,
  DECLINED,
  indexesForAddress,
  originAllowed,
  parseRequest,
  PROVIDER_CHANNEL,
  type EffectView,
  type EncodeBuild,
  type ProviderResponse,
} from '@bitcoin-computer/components'
import type { TxView } from './decode'
import { confirmationNote, type TransitionBuild } from './bitcoin'
import { sighashToSign } from './sign'

export type CardModel = TxView & { effect?: EffectView; note: string }

type Pending = {
  origin: string
  id: string
  psbt: string
  indexes: number[]
  previous: Record<number, string>
  broadcast: boolean
}

export type DrawerControllerOptions = {
  frameAncestors: string
  address: string
  publicKey: string
  parent: Window | null
  reply: (origin: string, body: ProviderResponse) => void
  sign: (psbt: string, indexes: number[], previous: Record<number, string>) => Promise<string>
  describe: (psbt: string) => Promise<TxView>
  verifyBuild?: (build: EncodeBuild, psbt: string) => Promise<EffectView>
  /**
   * Replay a transition read from the PSBT. The frame encodes it and the result
   * has to match the PSBT. A failure still leaves the decoded outputs on the card.
   */
  previewTransition?: (build: TransitionBuild, psbt: string) => Promise<EffectView>
  broadcast?: (signedPsbt: string) => Promise<string>
  onChange?: () => void
}

/**
 * Key-page request handler. A parent that is not on the allowlist is ignored.
 * sign() runs only from confirm(). Decline and close never call it.
 */
export class DrawerController {
  card: CardModel | null = null
  private pending: Pending | null = null
  private signing = false

  get hasRequest(): boolean {
    return this.pending !== null
  }

  constructor(private readonly options: DrawerControllerOptions) {}

  async onParentMessage(event: MessageEvent): Promise<void> {
    if (!this.options.parent || event.source !== this.options.parent) return
    if (!originAllowed(event.origin, this.options.frameAncestors)) return
    const request = parseRequest(event.data)
    if (!request) return
    if (request.method === 'getAddresses') {
      this.respond(event.origin, request.id, {
        address: this.options.address,
        publicKey: this.options.publicKey,
      })
      return
    }
    if (request.method === 'disconnect') {
      this.respond(event.origin, request.id, { ok: true })
      return
    }
    if (request.method === 'close') {
      this.close()
      return
    }
    // A restarted drawer delivers the same request again. That is not a second signature.
    if (this.pending?.id === request.id) return
    if (this.pending) {
      this.fail(event.origin, request.id, 'A request is already open.')
      return
    }
    const params = request.params
    if (!params?.psbt || typeof params.psbt !== 'string') {
      this.fail(event.origin, request.id, 'Missing PSBT.')
      return
    }
    const indexes = indexesForAddress(params.signInputs, this.options.address)
    if (!indexes) {
      this.fail(event.origin, request.id, 'No inputs for this address.')
      return
    }
    if (params.effect && !params.build) {
      this.fail(event.origin, request.id, 'An effect requires a transaction build.')
      return
    }
    this.pending = {
      origin: event.origin,
      id: request.id,
      psbt: params.psbt,
      indexes,
      previous: {},
      broadcast: params.broadcast === true,
    }
    this.options.onChange?.()
    try {
      const described = await this.options.describe(params.psbt)
      if (this.pending?.id !== request.id) return
      const signing = indexes.filter((index) => described.inputs[index]?.placeholder !== true)
      if (signing.length === 0) throw new Error('No inputs for this address.')
      for (const index of signing)
        sighashToSign(described.inputs[index]?.sighashType, index, described.outputs.length)
      let effect: EffectView | undefined
      let verified = false
      if (params.build) {
        if (!this.options.verifyBuild) throw new Error('This wallet cannot build the transaction.')
        effect = await this.options.verifyBuild(params.build, params.psbt)
        verified = true
      } else if (described.bitcoin?.build && this.options.previewTransition) {
        try {
          effect = await this.options.previewTransition(described.bitcoin.build, params.psbt)
          verified = true
        } catch {
          // The outputs still say who owns each object. Signing stays available.
          verified = false
        }
      }
      if (this.pending?.id !== request.id) return
      this.pending = { ...this.pending, indexes: signing, previous: described.previous }
      this.card = {
        ...described,
        effect,
        note: confirmationNote(described.bitcoin, verified),
      }
      this.options.onChange?.()
    } catch (error) {
      if (this.pending?.id === request.id) {
        this.pending = null
        this.card = null
        this.options.onChange?.()
      }
      this.fail(
        event.origin,
        request.id,
        error instanceof Error ? error.message : 'Could not read the transaction.',
      )
    }
  }

  async confirm(): Promise<void> {
    const pending = this.pending
    if (!pending || this.signing || !this.card) return
    this.signing = true
    try {
      const psbt = await this.options.sign(pending.psbt, pending.indexes, pending.previous)
      let txid: string | undefined
      if (pending.broadcast) {
        if (!this.options.broadcast) throw new Error('This wallet was not asked to broadcast.')
        txid = await this.options.broadcast(psbt)
      }
      this.respond(pending.origin, pending.id, txid ? { psbt, txid } : { psbt })
    } catch (error) {
      this.fail(pending.origin, pending.id, error instanceof Error ? error.message : 'Signing failed.')
    } finally {
      this.pending = null
      this.card = null
      this.signing = false
      this.options.onChange?.()
    }
  }

  decline(): void {
    this.finishWithoutSigning(DECLINED)
  }

  close(): void {
    this.finishWithoutSigning(CLOSED)
  }

  private finishWithoutSigning(message: string) {
    const pending = this.pending
    if (!pending || this.signing) return
    this.pending = null
    this.card = null
    this.fail(pending.origin, pending.id, message)
    this.options.onChange?.()
  }

  private respond(origin: string, id: string, result: unknown) {
    this.options.reply(origin, { channel: PROVIDER_CHANNEL, id, result })
  }

  private fail(origin: string, id: string, message: string) {
    this.options.reply(origin, { channel: PROVIDER_CHANNEL, id, error: { message } })
  }
}
