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

export type TxView = {
  inputs: { txid: string; vout: number; value: number; label: string }[]
  outputs: { value: number; label: string }[]
  fee: number
  previous: Record<number, string>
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
  prevouts: Prevout[],
): TxView {
  init()
  const network = networks.getNetwork(chain, networkName)
  const psbt = Psbt.fromBase64(psbtBase64, { network })
  if (prevouts.length !== psbt.txInputs.length) {
    throw new Error('Missing a previous output.')
  }
  const inputs = psbt.txInputs.map((input, index) => {
    const prev = prevouts[index]
    return {
      txid: txidOf(input.hash),
      vout: input.index,
      value: prev.value,
      label: outputLabel(prev.script, network, prev.address),
    }
  })
  const outputs = psbt.txOutputs.map((output) => ({
    value: Number(output.value),
    label: outputLabel(output.script.toString('hex'), network, output.address),
  }))
  const paid = inputs.reduce((sum, input) => sum + input.value, 0)
  const spent = outputs.reduce((sum, output) => sum + output.value, 0)
  const previous: Record<number, string> = {}
  prevouts.forEach((prev, index) => {
    previous[index] = prev.txHex
  })
  return { inputs, outputs, fee: paid - spent, previous }
}
