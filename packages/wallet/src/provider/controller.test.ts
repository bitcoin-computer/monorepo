import { CLOSED, DECLINED, PROVIDER_CHANNEL } from '@bitcoin-computer/components'
import { Transaction } from '@bitcoin-computer/nakamotojs'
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
  },
}

const effectWithoutBuild = {
  ...signRequest,
  params: {
    ...signRequest.params,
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
    expect(controller.card?.effect).toBeUndefined()
    expect(controller.card?.fee).toBe(100)
    expect(signs).toEqual([])
    await controller.confirm()
    expect(signs).toEqual(['cHNidA=='])
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: '1', result: { psbt: 'signed-psbt' } },
    ])
    expect(controller.card).toBeNull()
  })

  it('refuses an effect that has no build', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://dex.example', effectWithoutBuild))
    expect(controller.card).toBeNull()
    expect(signs).toEqual([])
    expect(replies).toEqual([
      {
        channel: PROVIDER_CHANNEL,
        id: '1',
        error: { message: 'An effect requires a transaction build.' },
      },
    ])
  })

  it('shows the builder effect and refuses a second request while the first is loading', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const replies: unknown[] = []
    const signs: unknown[] = []
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      reply: (_origin, body) => replies.push(body),
      describe: async () => {
        await gate
        return view
      },
      verifyBuild: async () => ({ res: { built: true } }),
      sign: async (psbt) => {
        signs.push(psbt)
        return 'signed-psbt'
      },
    })
    const request = {
      ...signRequest,
      params: {
        ...signRequest.params,
        effect: { res: { name: 'caller' } },
        build: {
          exp: '1',
          address: 'addr',
          chain: 'LTC',
          network: 'regtest',
          url: 'http://127.0.0.1:1031',
        },
      },
    }
    const first = controller.onParentMessage(message('https://dex.example', request))
    await Promise.resolve()
    await controller.confirm()
    expect(signs).toEqual([])
    await controller.onParentMessage(
      message('https://dex.example', { ...request, id: '2' }),
    )
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: '2', error: { message: 'A request is already open.' } },
    ])
    release()
    await first
    expect(controller.card?.effect?.res).toEqual({ built: true })
    await controller.confirm()
    expect(signs).toEqual(['cHNidA=='])
  })

  it('ignores a repeated delivery of the open request', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://dex.example', signRequest))
    await controller.onParentMessage(message('https://dex.example', signRequest))
    expect(replies).toEqual([])
    expect(signs).toEqual([])
    expect(controller.card?.fee).toBe(100)
  })

  it('shows a request while the card is still loading, and cancel does not sign', async () => {
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const replies: unknown[] = []
    const signs: unknown[] = []
    let changes = 0
    const controller = new DrawerController({
      frameAncestors: 'https://explorer.example',
      address: 'addr',
      publicKey: '02',
      parent,
      reply: (_origin, body) => replies.push(body),
      onChange: () => {
        changes += 1
      },
      describe: async () => {
        await gate
        return view
      },
      sign: async (psbt) => {
        signs.push(psbt)
        return 'signed-psbt'
      },
    })
    const pending = controller.onParentMessage(message('https://explorer.example', signRequest))
    await Promise.resolve()
    expect(controller.card).toBeNull()
    expect(controller.hasRequest).toBe(true)
    expect(changes).toBe(1)
    controller.decline()
    expect(controller.hasRequest).toBe(false)
    expect(controller.card).toBeNull()
    expect(signs).toEqual([])
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: '1', error: { message: DECLINED } },
    ])
    release()
    await pending
    expect(controller.card).toBeNull()
    expect(signs).toEqual([])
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

  it('refuses SIGHASH_NONE before the card', async () => {
    const replies: { error?: { message: string } }[] = []
    const signs: unknown[] = []
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      reply: (_origin, body) => replies.push(body as { error?: { message: string } }),
      describe: async () => ({
        ...view,
        inputs: [{ ...view.inputs[0], sighashType: Transaction.SIGHASH_NONE }],
      }),
      sign: async (psbt) => {
        signs.push(psbt)
        return 'signed-psbt'
      },
    })
    await controller.onParentMessage(message('https://dex.example', signRequest))
    expect(controller.card).toBeNull()
    expect(signs).toEqual([])
    expect(replies[0]?.error?.message).toBe('This wallet does not sign that signature type.')
  })

  it('refuses SINGLE|ANYONECANPAY on an input with no output at its index', async () => {
    const replies: { error?: { message: string } }[] = []
    const signs: unknown[] = []
    const saleType = Transaction.SIGHASH_SINGLE | Transaction.SIGHASH_ANYONECANPAY
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      reply: (_origin, body) => replies.push(body as { error?: { message: string } }),
      describe: async () => ({
        ...view,
        inputs: [{ ...view.inputs[0], sighashType: saleType }],
        outputs: [],
      }),
      sign: async (psbt) => {
        signs.push(psbt)
        return 'signed-psbt'
      },
    })
    await controller.onParentMessage(message('https://dex.example', signRequest))
    expect(controller.card).toBeNull()
    expect(signs).toEqual([])
    expect(replies[0]?.error?.message).toBe(
      'Input 0 has no output at its index. This wallet does not sign that.',
    )
  })

  it('shows the card for SINGLE|ANYONECANPAY when output 0 exists', async () => {
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      reply: () => {},
      describe: async () => ({
        ...view,
        inputs: [
          {
            ...view.inputs[0],
            sighashType: Transaction.SIGHASH_SINGLE | Transaction.SIGHASH_ANYONECANPAY,
          },
        ],
      }),
      sign: async () => 'signed-psbt',
    })
    await controller.onParentMessage(message('https://dex.example', signRequest))
    expect(controller.card).not.toBeNull()
    expect(controller.card?.outputs).toHaveLength(1)
  })

  it('does not sign a placeholder input', async () => {
    const signedIndexes: number[][] = []
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      reply: () => {},
      describe: async () => ({
        inputs: [
          { txid: '0'.repeat(64), vout: 0, value: 0, label: 'Filled in later', placeholder: true },
          { txid: 'bb', vout: 1, value: 500, label: 'mine' },
        ],
        outputs: view.outputs,
        fee: null,
        partial: true,
        previous: { 1: 'abcd' },
      }),
      sign: async (_psbt, indexes) => {
        signedIndexes.push(indexes)
        return 'signed-psbt'
      },
    })
    await controller.onParentMessage(
      message('https://dex.example', {
        ...signRequest,
        params: { psbt: 'cHNidA==', signInputs: { addr: [0, 1] } },
      }),
    )
    expect(controller.card?.partial).toBe(true)
    expect(controller.card?.inputs[0]?.label).toBe('Filled in later')
    await controller.confirm()
    expect(signedIndexes).toEqual([[1]])
  })

  it('closing the drawer does not sign', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://dex.example', signRequest))
    controller.close()
    expect(signs).toEqual([])
    expect(replies).toEqual([{ channel: PROVIDER_CHANNEL, id: '1', error: { message: CLOSED } }])
  })

  it('answers connect while the drawer stays unlocked', async () => {
    const { controller, replies, signs } = setup()
    const connect = { channel: PROVIDER_CHANNEL, id: 'a', method: 'getAddresses' }
    await controller.onParentMessage(message('https://dex.example', connect))
    await controller.onParentMessage(message('https://dex.example', { ...connect, id: 'b' }))
    expect(signs).toEqual([])
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: 'a', result: { address: 'addr', publicKey: '02' } },
      { channel: PROVIDER_CHANNEL, id: 'b', result: { address: 'addr', publicKey: '02' } },
    ])
  })

  it('disconnect locks the drawer and answers nothing further', async () => {
    const locks: number[] = []
    let described = 0
    const replies: unknown[] = []
    const signs: unknown[] = []
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      onLock: () => locks.push(1),
      reply: (_origin, body) => replies.push(body),
      describe: async () => {
        described += 1
        return view
      },
      sign: async (psbt) => {
        signs.push(psbt)
        return 'signed-psbt'
      },
    })
    await controller.onParentMessage(
      message('https://evil.example', { channel: PROVIDER_CHANNEL, id: 'no', method: 'disconnect' }),
    )
    expect(locks).toEqual([])
    await controller.onParentMessage(message('https://dex.example', signRequest))
    expect(controller.hasRequest).toBe(true)
    described = 0
    await controller.onParentMessage(
      message('https://dex.example', { channel: PROVIDER_CHANNEL, id: 'bye', method: 'disconnect' }),
    )
    expect(locks).toEqual([1])
    expect(signs).toEqual([])
    expect(described).toBe(0)
    expect(controller.card).toBeNull()
    expect(controller.hasRequest).toBe(false)
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: '1', error: { message: CLOSED } },
      { channel: PROVIDER_CHANNEL, id: 'bye', result: { ok: true } },
    ])
    await controller.onParentMessage(
      message('https://dex.example', { channel: PROVIDER_CHANNEL, id: 'next', method: 'getAddresses' }),
    )
    await controller.onParentMessage(message('https://dex.example', { ...signRequest, id: 'sign-2' }))
    expect(described).toBe(0)
    expect(signs).toEqual([])
    expect(replies).toHaveLength(2)
    await controller.onParentMessage(
      message('https://dex.example', { channel: PROVIDER_CHANNEL, id: 'bye-2', method: 'disconnect' }),
    )
    expect(locks).toEqual([1])
    expect(replies[replies.length - 1]).toEqual({
      channel: PROVIDER_CHANNEL,
      id: 'bye-2',
      result: { ok: true },
    })
  })

  it('does not return a signature that finishes after disconnect', async () => {
    let release: (psbt: string) => void = () => {}
    const gate = new Promise<string>((resolve) => {
      release = resolve
    })
    const locks: number[] = []
    const replies: unknown[] = []
    const controller = new DrawerController({
      frameAncestors: 'https://dex.example',
      address: 'addr',
      publicKey: '02',
      parent,
      onLock: () => locks.push(1),
      reply: (_origin, body) => replies.push(body),
      describe: async () => view,
      sign: () => gate,
    })
    await controller.onParentMessage(message('https://dex.example', signRequest))
    const confirming = controller.confirm()
    await controller.onParentMessage(
      message('https://dex.example', { channel: PROVIDER_CHANNEL, id: 'bye', method: 'disconnect' }),
    )
    release('signed-psbt')
    await confirming
    expect(locks).toEqual([1])
    expect(replies).toEqual([
      { channel: PROVIDER_CHANNEL, id: '1', error: { message: CLOSED } },
      { channel: PROVIDER_CHANNEL, id: 'bye', result: { ok: true } },
    ])
  })

  it('a close message drops the card and does not sign', async () => {
    const { controller, replies, signs } = setup()
    await controller.onParentMessage(message('https://dex.example', signRequest))
    await controller.onParentMessage(
      message('https://dex.example', { channel: PROVIDER_CHANNEL, id: '9', method: 'close' }),
    )
    expect(signs).toEqual([])
    expect(controller.card).toBeNull()
    expect(controller.hasRequest).toBe(false)
    expect(replies).toEqual([{ channel: PROVIDER_CHANNEL, id: '1', error: { message: CLOSED } }])
  })
})
