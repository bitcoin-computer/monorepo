import { Buffer } from 'buffer'
import { describe, expect, it } from 'vitest'
import { networks, opcodes, payments, script } from '@bitcoin-computer/nakamotojs'
import { indexesWalletCanSpend, outputScriptPaysKey, WATCH_PUBLIC_KEY } from '../src/provider/computer'

const network = networks.getNetwork('LTC', 'regtest')

describe('indexes this wallet can spend', () => {
  it('lists only previous outputs this key can spend', async () => {
    const ours = Buffer.from(WATCH_PUBLIC_KEY, 'hex')
    const other = Buffer.alloc(33, 4)
    other[0] = 0x02
    const oursScript = payments.p2pkh({ pubkey: ours, network }).output
    const otherScript = payments.p2pkh({ pubkey: other, network }).output
    if (!oursScript || !otherScript) throw new Error('missing output script')
    const multisig = script.compile([opcodes.OP_1, ours, opcodes.OP_1, opcodes.OP_CHECKMULTISIG])
    expect(outputScriptPaysKey(oursScript, ours)).toBe(true)
    expect(outputScriptPaysKey(otherScript, ours)).toBe(false)
    expect(outputScriptPaysKey(multisig, ours)).toBe(true)

    const zero = Buffer.alloc(32, 0)
    const ownHash = Buffer.alloc(32, 1)
    const otherHash = Buffer.alloc(32, 2)
    const multiHash = Buffer.alloc(32, 3)
    const loaded: string[] = []
    const indexes = await indexesWalletCanSpend(
      [
        { hash: ownHash, index: 0 },
        { hash: zero, index: 0 },
        { hash: otherHash, index: 1 },
        { hash: multiHash, index: 2 },
      ],
      WATCH_PUBLIC_KEY,
      async (txid, vout) => {
        loaded.push(`${txid}:${vout}`)
        if (txid === Buffer.from(ownHash).reverse().toString('hex')) return oursScript
        if (txid === Buffer.from(otherHash).reverse().toString('hex')) return otherScript
        return multisig
      },
    )
    expect(indexes).toEqual([0, 3])
    expect(loaded.some((id) => id.startsWith('0'.repeat(64)))).toBe(false)
  })
})
