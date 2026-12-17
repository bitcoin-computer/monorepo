import { Buffer } from 'buffer'
import {
  address,
  initEccLib,
  networks,
  opcodes,
  Psbt,
  script,
  type Network,
} from '@bitcoin-computer/nakamotojs'
import * as ecc from '@bitcoin-computer/secp256k1'

let eccReady = false
function init() {
  if (eccReady) return
  initEccLib(ecc)
  eccReady = true
}

export type Prevout = {
  txHex: string
  value: number
  script: string
  address?: string
}

export type TxInputView = {
  txid: string
  vout: number
  value: number
  label: string
  /** All-zero outpoint. The payment mock is filled in later and this wallet does not sign it. */
  placeholder?: boolean
  sighashType?: number
}

export type TxView = {
  inputs: TxInputView[]
  outputs: { value: number; label: string }[]
  fee: number | null
  /** A placeholder input is still empty, so the fee is not final. */
  partial?: boolean
  previous: Record<number, string>
}

/** Payment mocks spend the all-zero txid. There is no previous transaction to load. */
export function isPlaceholderHash(hash: Uint8Array): boolean {
  return hash.length === 32 && hash.every((byte) => byte === 0)
}

export function isBareMultisig(scriptHex: string): boolean {
  const compiled = Buffer.from(scriptHex, 'hex')
  const stack = script.decompile(compiled)
  if (!stack || stack.length < 3) return false
  const first = stack[0]
  const last = stack[stack.length - 1]
  if (typeof first !== 'number' || typeof last !== 'number') return false
  if (last !== opcodes.OP_CHECKMULTISIG) return false
  return first >= opcodes.OP_1 && first <= opcodes.OP_16
}

export function outputLabel(scriptHex: string, network: Network, known?: string): string {
  if (known) return known
  if (isBareMultisig(scriptHex)) return 'Data'
  try {
    return address.fromOutputScript(Buffer.from(scriptHex, 'hex'), network)
  } catch {
    return 'Unknown'
  }
}

export function txidOf(hash: Buffer): string {
  return Buffer.from(hash).reverse().toString('hex')
}

export function describeTransaction(
  psbtBase64: string,
  chain: string,
  networkName: string,
  prevouts: (Prevout | null)[],
): TxView {
  init()
  const network = networks.getNetwork(chain, networkName)
  const psbt = Psbt.fromBase64(psbtBase64, { network })
  if (prevouts.length !== psbt.txInputs.length) {
    throw new Error('Missing a previous output.')
  }
  const inputs = psbt.txInputs.map((input, index) => {
    const txid = txidOf(input.hash)
    const sighashType = psbt.data.inputs[index]?.sighashType
    if (isPlaceholderHash(input.hash)) {
      return {
        txid,
        vout: input.index,
        value: 0,
        label: 'Filled in later',
        placeholder: true,
        sighashType,
      }
    }
    const prev = prevouts[index]
    if (!prev) throw new Error('Missing a previous output.')
    return {
      txid,
      vout: input.index,
      value: prev.value,
      label: outputLabel(prev.script, network, prev.address),
      sighashType,
    }
  })
  const outputs = psbt.txOutputs.map((output) => ({
    value: Number(output.value),
    label: outputLabel(output.script.toString('hex'), network, output.address),
  }))
  const partial = inputs.some((input) => input.placeholder)
  const previous: Record<number, string> = {}
  prevouts.forEach((prev, index) => {
    if (prev) previous[index] = prev.txHex
  })
  if (partial) return { inputs, outputs, fee: null, partial: true, previous }
  const paid = inputs.reduce((sum, input) => sum + input.value, 0)
  const spent = outputs.reduce((sum, output) => sum + output.value, 0)
  return { inputs, outputs, fee: paid - spent, previous }
}
