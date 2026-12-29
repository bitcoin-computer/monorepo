import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Buffer } from 'node:buffer'
import { ECPairFactory } from 'ecpair'
import * as ecc from '@bitcoin-computer/secp256k1'
import { Computer } from '@bitcoin-computer/lib'
import { networks, payments, Transaction } from '@bitcoin-computer/nakamotojs'
import { psbtCoversUnfunded, txHexToPsbt } from '../../components/src/provider/psbt.ts'
import { describeTransaction } from '../src/provider/decode.ts'
import { bitcoinFromHex, confirmationNote } from '../src/provider/bitcoin.ts'

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const ECPair = ECPairFactory(ecc)

function computer() {
  return new Computer({
    chain: 'LTC',
    network: 'regtest',
    url: 'http://127.0.0.1:1031',
    mnemonic: PHRASE,
  })
}

function plain(value) {
  const text = JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item))
  return text === undefined ? undefined : JSON.parse(text)
}

function payerPrevouts(tx) {
  return tx.ins.map(() => ({ txHex: '00', value: 100000, script: '51', address: 'payer' }))
}

describe('PSBT signed without a build', () => {
  it('shows object owners, the expression, and a replay that matches the PSBT', async () => {
    const lib = computer()
    const owner = lib.getPublicKey()
    const other = ECPair.fromPrivateKey(Buffer.alloc(32, 2)).publicKey.toString('hex')
    const exp = `class C extends Contract {
      constructor() {
        super({ _owners: ['${owner}', '${other}'], _satoshis: 20000n })
      }
    }
    new C()`
    const { tx, effect } = await lib.encode({ exp, fund: false, sign: false })
    assert.ok(tx)
    const created = Transaction.fromHex(tx.toHex())
    const network = networks.getNetwork('LTC', 'regtest')
    const psbt = txHexToPsbt(created.toHex(), network)
    const view = describeTransaction(psbt, 'LTC', 'regtest', payerPrevouts(created))
    const sorted = [owner, other].sort()

    assert.equal(view.bitcoin?.kind, 'transition')
    assert.match(view.bitcoin?.exp ?? '', /new C\(\)/)
    assert.deepEqual(view.bitcoin?.build?.env, {})
    assert.equal(view.outputs[0]?.label, 'Object')
    assert.equal(view.outputs[0]?.extra, `Owners ${sorted.join(', ')}`)
    assert.equal(view.outputs[0]?.value, 20000)
    assert.equal(
      view.outputs.some((output) => output.label === 'Data'),
      false,
    )
    assert.equal(
      view.outputs.some((output) => output.label === 'Metadata'),
      true,
    )

    const replay = await lib.encode({
      exp: view.bitcoin?.build?.exp,
      env: view.bitcoin?.build?.env,
      mod: view.bitcoin?.build?.mod,
      fund: false,
      sign: false,
    })
    assert.ok(replay.tx)
    assert.equal(replay.tx.toHex(), tx.toHex())
    const result = plain(effect.res)
    assert.ok(Array.isArray(result._owners))
    assert.ok(result._owners.includes(owner))
    assert.ok(result._owners.includes(other))
    assert.match(confirmationNote(view.bitcoin, true), /replayed/)

    // A funded sign adds inputs after the payload. The PSBT then keeps version 1,
    // so the unfunded replay is a prefix of what the app asks the wallet to sign.
    const funded = Transaction.fromHex(tx.toHex())
    funded.addInput(Buffer.alloc(32, 4), 0)
    const change = payments.p2pkh({ pubkey: Buffer.from(owner, 'hex'), network }).output
    funded.addOutput(change, 50000n)
    const fundedPsbt = txHexToPsbt(funded.toHex(), network)
    assert.equal(psbtCoversUnfunded(fundedPsbt, replay.tx.toHex(), network).ok, true)

    const spend = new Transaction()
    spend.addInput(created.getHash(), 0)
    const payment = payments.p2pkh({ pubkey: Buffer.from(owner, 'hex'), network })
    spend.addOutput(payment.output, 10000n)
    const spent = describeTransaction(txHexToPsbt(spend.toHex(), network), 'LTC', 'regtest', [
      {
        txHex: created.toHex(),
        value: Number(created.outs[0].value),
        script: created.outs[0].script.toString('hex'),
      },
    ])
    assert.equal(spent.inputs[0]?.label, 'Object')
    assert.deepEqual(spent.inputs[0]?.owners, sorted)
  })

  it('keeps a non-Bitcoin-Computer output labeled Data', () => {
    const network = networks.getNetwork('LTC', 'regtest')
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 2), 1)
    tx.addOutput(Buffer.from('512102' + 'aa'.repeat(32) + '51ae', 'hex'), 1000n)
    const psbt = txHexToPsbt(tx.toHex(), network)
    const view = describeTransaction(psbt, 'LTC', 'regtest', [
      { txHex: '00', value: 2000, script: '51', address: 'from-address' },
    ])
    assert.equal(bitcoinFromHex(tx.toHex()), undefined)
    assert.equal(view.bitcoin, undefined)
    assert.equal(view.outputs[0]?.label, 'Data')
    assert.equal(view.inputs[0]?.label, 'from-address')
    assert.match(confirmationNote(view.bitcoin, false), /no Bitcoin Computer payload/)
  })

  it('still names the object when a change output is added after the payload', async () => {
    const lib = computer()
    const owner = lib.getPublicKey()
    const exp = `class C extends Contract {
      constructor() {
        super({ _owners: ['${owner}'], _satoshis: 20000n })
      }
    }
    new C()`
    const { tx } = await lib.encode({ exp, fund: false, sign: false })
    assert.ok(tx)
    const network = networks.getNetwork('LTC', 'regtest')
    const funded = Transaction.fromHex(tx.toHex())
    funded.addInput(Buffer.alloc(32, 4), 0)
    const change = payments.p2pkh({ pubkey: Buffer.from(owner, 'hex'), network }).output
    funded.addOutput(change, 50000n)
    const psbt = txHexToPsbt(funded.toHex(), network)
    const view = describeTransaction(psbt, 'LTC', 'regtest', [
      ...payerPrevouts(Transaction.fromHex(tx.toHex())),
      { txHex: '00', value: 80000, script: change.toString('hex'), address: 'change-owner' },
    ])
    assert.equal(view.outputs[0]?.label, 'Object')
    assert.equal(view.outputs[0]?.extra, `Owners ${owner}`)
    assert.equal(view.inputs.at(-1)?.label, 'change-owner')
    assert.notEqual(view.outputs.at(-1)?.label, 'Object')
    assert.notEqual(view.outputs.at(-1)?.label, 'Data')
    assert.notEqual(view.outputs.at(-1)?.label, 'Metadata')
    assert.equal(psbtCoversUnfunded(psbt, tx.toHex(), network).ok, true)
    assert.ok(Transaction.fromHex(funded.toHex()).outs.length > 1)
    assert.match(confirmationNote(view.bitcoin, false), /not verified/)
    assert.match(view.bitcoin?.exp ?? '', /new C\(\)/)
  })
})
