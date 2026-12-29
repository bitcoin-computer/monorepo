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
// The .ts suffix lets the node:test runner load this module. Vite accepts it.
import { bitcoinFromHex, ownersAt, type BitcoinPayload } from './bitcoin.ts'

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
  /** Set when this input spends a Bitcoin Computer object. */
  owners?: string[]
}

export type TxOutputView = {
  value: number
  label: string
  extra?: string
}

export type TxView = {
  inputs: TxInputView[]
  outputs: TxOutputView[]
  fee: number | null
  /** Sum of the data outputs that include the BCDB key. 0 when the fee is not final. */
  bcdbFee?: number
  /** A placeholder input is still empty, so the fee is not final. */
  partial?: boolean
  previous: Record<number, string>
  /** Present when the PSBT itself carries a Bitcoin Computer payload. */
  bitcoin?: BitcoinPayload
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

/**
 * BCDB keys that the library puts into data outputs
 * (packages/lib-secret/src/wallet.ts in Bitcoin-Computer-Secrets/workspace).
 */
const BCDB_KEYS: Record<string, string> = {
  'any-testnet': '020a6ece486f4e8ccbba59b689bbfb99a8dd6b49db498c6991d6845e002b5ddf8f',
  'LTC-mainnet': '029f5f3d2a46bf9bd17437cd447a09b2e98df1740afa8397cf06a8b25a6c5dffac',
  'BTC-mainnet': '03c6265f8e6997149a13bdf02b3be65e8929206a1d36e68a75928793f30f59eb52',
  'PEPE-mainnet': '035c2e6d55d5c03a709247af9a7a2dfc0bf40fdcbdcfe66f376cdcf7fab4113113',
  'DOGE-mainnet': '03a558c1ca6263ccd070005dc24f4555031998a6fb793f816624fd12e8dc5a5755',
}

export function bcdbKeyFor(chain: string, networkName: string): string | undefined {
  if (networkName === 'regtest' || networkName === 'testnet') return BCDB_KEYS['any-testnet']
  return BCDB_KEYS[`${chain}-${networkName}`]
}

/** BCDB's fee: the sum of the bare multisig data outputs that include the BCDB key. */
export function bcdbFeeOf(
  outputs: { value: number; scriptHex: string }[],
  chain: string,
  networkName: string,
): number {
  const key = bcdbKeyFor(chain, networkName)
  if (!key) return 0
  return outputs
    .filter((output) => isBareMultisig(output.scriptHex) && output.scriptHex.includes(key))
    .reduce((sum, output) => sum + output.value, 0)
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

function txHexFromPsbt(psbt: Psbt): string {
  const unsigned = (
    psbt.data as { globalMap?: { unsignedTx?: { tx?: { toHex?: () => string } } } }
  ).globalMap?.unsignedTx?.tx
  const hex = unsigned?.toHex?.()
  if (typeof hex !== 'string' || hex.length === 0) throw new Error('Could not read the transaction.')
  return hex
}

function objectExtra(owners: string[]): string {
  return owners.length > 0 ? `Owners ${owners.join(', ')}` : 'No owner key in this output'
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
  const bitcoin = bitcoinFromHex(txHexFromPsbt(psbt))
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
    const owners = ownersAt(prev.txHex, input.index)
    return {
      txid,
      vout: input.index,
      value: prev.value,
      label: owners ? 'Object' : outputLabel(prev.script, network, prev.address),
      sighashType,
      ...(owners ? { owners } : {}),
    }
  })
  const outputs = psbt.txOutputs.map((output, index) => {
    const value = Number(output.value)
    const scriptHex = output.script.toString('hex')
    const object = bitcoin?.objects[index]
    if (object) return { value, label: 'Object', extra: objectExtra(object.owners) }
    if (bitcoin && isBareMultisig(scriptHex)) {
      return { value, label: 'Metadata', extra: 'Bitcoin Computer metadata' }
    }
    return { value, label: outputLabel(scriptHex, network, output.address) }
  })
  const partial = inputs.some((input) => input.placeholder)
  const previous: Record<number, string> = {}
  prevouts.forEach((prev, index) => {
    if (prev) previous[index] = prev.txHex
  })
  const body = bitcoin ? { bitcoin } : {}
  if (partial) return { inputs, outputs, fee: null, bcdbFee: 0, partial: true, previous, ...body }
  const paid = inputs.reduce((sum, input) => sum + input.value, 0)
  const spent = outputs.reduce((sum, output) => sum + output.value, 0)
  const bcdbFee = bcdbFeeOf(
    psbt.txOutputs.map((output) => ({
      value: Number(output.value),
      scriptHex: output.script.toString('hex'),
    })),
    chain,
    networkName,
  )
  return { inputs, outputs, fee: paid - spent, bcdbFee, previous, ...body }
}
