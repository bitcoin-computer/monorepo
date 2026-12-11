import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Buffer } from 'node:buffer'
import { ECPairFactory } from 'ecpair'
import * as ecc from '@bitcoin-computer/secp256k1'
import { networks, opcodes, payments, Psbt, script, Transaction } from '@bitcoin-computer/nakamotojs'
import { txHexToPsbt } from '../../components/src/provider/psbt.ts'
import { describeTransaction, isBareMultisig, outputLabel } from '../src/provider/decode.ts'
import { signListedInputs, signerFromMnemonic } from '../src/provider/sign.ts'

const PHRASE =
  'abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about'
const REGTEST_ADDRESS = 'mmeJodQkoN5u1W2XGYkbY9bjGeEn3q5pvD'
const ECPair = ECPairFactory(ecc)

describe('Litecoin PSBT', () => {
  it('derives the library address and signs a p2pkh input with nakamotojs', () => {
    const signer = signerFromMnemonic(PHRASE, 'LTC', 'regtest')
    assert.equal(signer.address, REGTEST_ADDRESS)
    const network = networks.getNetwork('LTC', 'regtest')
    const payment = payments.p2pkh({ pubkey: signer.publicKey, network })
    const prev = new Transaction()
    prev.addInput(Buffer.alloc(32, 1), 0)
    prev.addOutput(payment.output, 100000n)
    const spend = new Transaction()
    spend.addInput(prev.getHash(), 0)
    spend.addOutput(payment.output, 90000n)
    const signed = signListedInputs({
      psbt: txHexToPsbt(spend.toHex(), network),
      indexes: [0],
      signer,
      network,
      previous: { 0: prev.toHex() },
    })
    const psbt = Psbt.fromBase64(signed, { network })
    assert.equal(
      psbt.validateSignaturesOfInput(0, (pubkey, hash, signature) =>
        ECPair.fromPublicKey(pubkey).verify(hash, signature),
      ),
      true,
    )
    assert.match(psbt.finalizeAllInputs().extractTransaction().getId(), /^[0-9a-f]{64}$/)
  })

  it('signs an input that already has nonWitnessUtxo', () => {
    const signer = signerFromMnemonic(PHRASE, 'LTC', 'regtest')
    const network = networks.getNetwork('LTC', 'regtest')
    const payment = payments.p2pkh({ pubkey: signer.publicKey, network })
    const prev = new Transaction()
    prev.addInput(Buffer.alloc(32, 1), 0)
    prev.addOutput(payment.output, 100000n)
    const spend = new Transaction()
    spend.addInput(prev.getHash(), 0)
    spend.addOutput(payment.output, 90000n)
    const psbt = Psbt.fromBase64(txHexToPsbt(spend.toHex(), network), { network })
    psbt.updateInput(0, { nonWitnessUtxo: Buffer.from(prev.toHex(), 'hex') })
    const signed = signListedInputs({
      psbt: psbt.toBase64(),
      indexes: [0],
      signer,
      network,
      previous: { 0: prev.toHex() },
    })
    const parsed = Psbt.fromBase64(signed, { network })
    assert.equal(
      parsed.validateSignaturesOfInput(0, (pubkey, hash, signature) =>
        ECPair.fromPublicKey(pubkey).verify(hash, signature),
      ),
      true,
    )
  })
})

describe('transaction view', () => {
  it('labels a bare multisig output as data', () => {
    const data = script.compile([
      opcodes.OP_1,
      Buffer.from('hello'),
      opcodes.OP_1,
      opcodes.OP_CHECKMULTISIG,
    ])
    const hex = data.toString('hex')
    const network = networks.getNetwork('LTC', 'regtest')
    assert.equal(isBareMultisig(hex), true)
    assert.equal(outputLabel(hex, network), 'Data')
  })

  it('computes the fee from previous outputs and output values', () => {
    const network = networks.getNetwork('LTC', 'regtest')
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 2), 1)
    tx.addOutput(Buffer.from('0014' + '11'.repeat(20), 'hex'), 90000n)
    const view = describeTransaction(txHexToPsbt(tx.toHex(), network), 'LTC', 'regtest', [
      { txHex: '00', value: 100000, script: '51', address: 'from-address' },
    ])
    assert.equal(view.inputs[0].label, 'from-address')
    assert.equal(view.inputs[0].value, 100000)
    assert.equal(view.outputs[0].value, 90000)
    assert.equal(view.fee, 10000)
    assert.notEqual(view.outputs[0].label, 'Data')
  })
})
