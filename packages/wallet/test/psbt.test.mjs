import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Buffer } from 'node:buffer'
import { ECPairFactory } from 'ecpair'
import * as ecc from '@bitcoin-computer/secp256k1'
import {
  networks,
  opcodes,
  payments,
  Psbt,
  script,
  Transaction,
} from '@bitcoin-computer/nakamotojs'
import { txHexToPsbt } from '../../components/src/provider/psbt.ts'
import {
  describeTransaction,
  isBareMultisig,
  isPlaceholderHash,
  outputLabel,
} from '../src/provider/decode.ts'
import { prevoutsForInputs } from '../src/provider/prevout.ts'
import { sighashNote, signListedInputs, signerFromMnemonic } from '../src/provider/sign.ts'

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

  it('signs SIGHASH_SINGLE | SIGHASH_ANYONECANPAY and refuses any other type', () => {
    const signer = signerFromMnemonic(PHRASE, 'LTC', 'regtest')
    const network = networks.getNetwork('LTC', 'regtest')
    const payment = payments.p2pkh({ pubkey: signer.publicKey, network })
    const prev = new Transaction()
    prev.addInput(Buffer.alloc(32, 1), 0)
    prev.addOutput(payment.output, 100000n)
    const spend = new Transaction()
    spend.addInput(prev.getHash(), 0)
    spend.addOutput(payment.output, 90000n)
    const saleType = Transaction.SIGHASH_SINGLE | Transaction.SIGHASH_ANYONECANPAY
    const psbt = Psbt.fromBase64(txHexToPsbt(spend.toHex(), network), { network })
    psbt.updateInput(0, { sighashType: saleType })
    const signed = signListedInputs({
      psbt: psbt.toBase64(),
      indexes: [0],
      signer,
      network,
      previous: { 0: prev.toHex() },
    })
    const parsed = Psbt.fromBase64(signed, { network })
    const signature = parsed.data.inputs[0].partialSig[0].signature
    assert.equal(script.signature.decode(signature).hashType, saleType)
    assert.equal(
      sighashNote(saleType, 0),
      'This signature covers only input 0 and output 0. Other inputs and outputs can change.',
    )
    assert.equal(sighashNote(Transaction.SIGHASH_ALL, 0), undefined)

    const refused = Psbt.fromBase64(txHexToPsbt(spend.toHex(), network), { network })
    refused.updateInput(0, { sighashType: Transaction.SIGHASH_NONE })
    assert.throws(
      () =>
        signListedInputs({
          psbt: refused.toBase64(),
          indexes: [0],
          signer,
          network,
          previous: { 0: prev.toHex() },
        }),
      /This wallet does not sign that signature type/,
    )

    const unmatched = new Transaction()
    unmatched.addInput(prev.getHash(), 0)
    unmatched.addInput(Buffer.alloc(32, 3), 0)
    unmatched.addOutput(payment.output, 90000n)
    const noOutput = Psbt.fromBase64(txHexToPsbt(unmatched.toHex(), network), { network })
    noOutput.updateInput(1, { sighashType: saleType })
    assert.throws(
      () =>
        signListedInputs({
          psbt: noOutput.toBase64(),
          indexes: [1],
          signer,
          network,
          previous: { 1: prev.toHex() },
        }),
      /has no output at its index/,
    )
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

  it('shows a placeholder input as filled in later and does not load it', async () => {
    const network = networks.getNetwork('LTC', 'regtest')
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 2), 0)
    tx.addInput(Buffer.alloc(32, 0), 0)
    tx.addOutput(Buffer.from('51', 'hex'), 90000n)
    const loaded = []
    const prevouts = await prevoutsForInputs(tx.ins, async (txid) => {
      loaded.push(txid)
      return { txHex: '00', outs: [{ value: 100000, script: '51', address: 'from-address' }] }
    })
    assert.deepEqual(loaded, [Buffer.from(tx.ins[0].hash).reverse().toString('hex')])
    assert.equal(isPlaceholderHash(tx.ins[1].hash), true)
    assert.equal(prevouts[1], null)
    const view = describeTransaction(txHexToPsbt(tx.toHex(), network), 'LTC', 'regtest', prevouts)
    assert.equal(view.partial, true)
    assert.equal(view.fee, null)
    assert.equal(view.inputs[1].label, 'Filled in later')
    assert.equal(view.inputs[1].placeholder, true)
    assert.equal(view.previous[1], undefined)
    assert.equal(view.previous[0], '00')
  })
})

describe("BCDB's fee", () => {
  const BCDB_TEST_KEY = '020a6ece486f4e8ccbba59b689bbfb99a8dd6b49db498c6991d6845e002b5ddf8f'
  const OTHER_KEY = '03' + '22'.repeat(32)
  const dataKey = Buffer.from('33'.repeat(31), 'hex')
  const dataScript = (key) =>
    script.compile([
      opcodes.OP_1,
      dataKey,
      dataKey,
      Buffer.from(key, 'hex'),
      opcodes.OP_3,
      opcodes.OP_CHECKMULTISIG,
    ])

  it('sums the data outputs that include the BCDB key for the chain and network', () => {
    const network = networks.getNetwork('LTC', 'regtest')
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 2), 1)
    tx.addOutput(Buffer.from('0014' + '11'.repeat(20), 'hex'), 90000n)
    tx.addOutput(dataScript(BCDB_TEST_KEY), 7860n)
    tx.addOutput(dataScript(BCDB_TEST_KEY), 6840n)
    tx.addOutput(dataScript(OTHER_KEY), 7860n)
    const view = describeTransaction(txHexToPsbt(tx.toHex(), network), 'LTC', 'regtest', [
      { txHex: '00', value: 120000, script: '51', address: 'from-address' },
    ])
    assert.equal(view.fee, 7440)
    assert.equal(view.bcdbFee, 14700)
  })

  it('is 0 for a transaction without data outputs that include the BCDB key', () => {
    const network = networks.getNetwork('LTC', 'regtest')
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 2), 1)
    tx.addOutput(Buffer.from('0014' + '11'.repeat(20), 'hex'), 90000n)
    const view = describeTransaction(txHexToPsbt(tx.toHex(), network), 'LTC', 'regtest', [
      { txHex: '00', value: 100000, script: '51', address: 'from-address' },
    ])
    assert.equal(view.fee, 10000)
    assert.equal(view.bcdbFee, 0)
  })

  it('is 0 for a partial transaction', () => {
    const network = networks.getNetwork('LTC', 'regtest')
    const tx = new Transaction()
    tx.addInput(Buffer.alloc(32, 0), 0)
    tx.addOutput(dataScript(BCDB_TEST_KEY), 7860n)
    const view = describeTransaction(txHexToPsbt(tx.toHex(), network), 'LTC', 'regtest', [null])
    assert.equal(view.partial, true)
    assert.equal(view.fee, null)
    assert.equal(view.bcdbFee, 0)
  })
})
