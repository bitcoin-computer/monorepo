import { Computer } from '@bitcoin-computer/lib'
import { plainJson } from '@bitcoin-computer/components'
import { containsKeyMaterial, FRAME_CHANNEL, type FrameRequest } from './protocol'

/**
 * Sandboxed frame. It builds an unsigned transaction with the watch-only
 * library. It has no key material. Messages go to the parent with targetOrigin
 * '*' because a sandboxed frame's parent does not share this origin.
 */
function reply(id: string, body: Record<string, unknown>) {
  window.parent.postMessage({ channel: FRAME_CHANNEL, id, ...body }, '*')
}

window.addEventListener('message', (event) => {
  if (event.source !== window.parent) return
  const data = event.data as FrameRequest | undefined
  if (!data || data.channel !== FRAME_CHANNEL || typeof data.id !== 'string') return
  if (containsKeyMaterial(data) || containsKeyMaterial(data.build)) {
    reply(data.id, { error: { message: 'Refusing key material.' } })
    return
  }
  const build = data.build
  if (!build || typeof build.exp !== 'string' || typeof build.address !== 'string') {
    reply(data.id, { error: { message: 'Missing encode inputs.' } })
    return
  }
  void encode(data.id, build)
})

window.parent.postMessage({ channel: FRAME_CHANNEL, ready: true }, '*')

async function encode(id: string, build: FrameRequest['build']) {
  try {
    const computer = new Computer({
      address: build.address,
      publicKey: build.publicKey,
      chain: build.chain,
      network: build.network,
      url: build.url,
    })
    const { tx, effect } = await computer.encode({
      exp: build.exp,
      env: build.env,
      mod: build.mod,
      fund: false,
      sign: false,
    })
    reply(id, {
      txHex: tx ? tx.toHex() : '',
      effect: plainJson({ res: effect?.res, env: effect?.env }),
    })
  } catch (error) {
    reply(id, { error: { message: error instanceof Error ? error.message : 'Encode failed.' } })
  }
}
