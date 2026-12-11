import { CLOSED, DECLINED, PROVIDER_CHANNEL } from '@bitcoin-computer/components'
import { DrawerController } from './controller'
import type { TxView } from './decode'

const parent = {} as Window
const view: TxView = {
  inputs: [{ txid: 'aa', vout: 0, value: 1000, label: 'from' }],
  outputs: [{ value: 900, label: 'to' }],
  fee: 100,
  previous: { 0: '00' },
}

function setup() {
  const replies: unknown[] = []
  const signs: unknown[] = []
  const controller = new DrawerController({
    frameAncestors: 'https://dex.example https://explorer.example',
    address: 'addr',
    publicKey: '02',
    parent,
    reply: (_origin, body) => replies.push(body),
    describe: async () => view,
    sign: async (psbt) => {
      signs.push(psbt)
      return 'signed-psbt'
    },
  })
  return { controller, replies, signs }
}

function message(origin: string, body: unknown, source: unknown = parent): MessageEvent {
  return { origin, source, data: body } as MessageEvent
}

const signRequest = {
  channel: PROVIDER_CHANNEL,
  id: '1',
  method: 'signPsbt',
  params: {
    psbt: 'cHNidA==',
    signInputs: { addr: [0] },
    effect: { res: { name: 'coin' }, env: { smartObject: 'prev:0' } },
  },
}

describe('drawer controller', () => {
  it('ignores a parent that is not on the allowlist', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://evil.example', signRequest))
    expect(controller.card).toBeNull()
    expect(replies).toEqual([])
    expect(signs).toEqual([])
  })

  it('shows the card and returns a signed PSBT only after confirm', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://dex.example', signRequest))
    expect(controller.card?.effect?.res).toEqual({ name: 'coin' })
    expect(controller.card?.fee).toBe(100)
    expect(signs).toEqual([])
    await controller.confirm()
    expect(signs).toEqual(['cHNidA=='])
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: '1', result: { psbt: 'signed-psbt' } },
    ])
    expect(controller.card).toBeNull()
  })

  it('decline errors and does not sign', () => {
    const { controller, replies, signs } = setup()
    return controller.onParentMessage(message('https://explorer.example', signRequest)).then(() => {
      controller.decline()
      expect(signs).toEqual([])
      expect(replies).toEqual([
        { channel: PROVIDER_CHANNEL, id: '1', error: { message: DECLINED } },
      ])
    })
  })

  it('closing the drawer does not sign', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://dex.example', signRequest))
    controller.close()
    expect(signs).toEqual([])
    expect(replies).toEqual([{ channel: PROVIDER_CHANNEL, id: '1', error: { message: CLOSED } }])
  })
})
