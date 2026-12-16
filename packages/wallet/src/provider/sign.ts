import { Buffer } from 'buffer'
import { BIP32Factory } from 'bip32'
import * as bip39 from 'bip39'
import { ECPairFactory } from 'ecpair'
import * as ecc from '@bitcoin-computer/secp256k1'
import {
  getPath,
  initEccLib,
  networks,
  payments,
  Psbt,
  Transaction,
  type Network,
} from '@bitcoin-computer/nakamotojs'

const bip32 = BIP32Factory(ecc)
const ECPair = ECPairFactory(ecc)

let ready = false

function init() {
  if (ready) return
  initEccLib(ecc)
  ready = true
}

export type PsbtSigner = {
  publicKey: Buffer
  sign(hash: Buffer): Buffer
}

/** Same path the library uses. nakamotojs signs the PSBT; this only derives the key. */
export function signerFromMnemonic(
  mnemonic: string,
  chain: string,
  network: string,
  passphrase = '',
): PsbtSigner & { address: string; network: Network } {
  init()
  const seed = bip39.mnemonicToSeedSync(mnemonic, passphrase)
  try {
    const net = networks.getNetwork(chain, network)
    const node = bip32.fromSeed(seed, net).derivePath(getPath({ chain, network }))
    if (!node.privateKey) throw new Error('Could not derive a private key.')
    const key = ECPair.fromPrivateKey(node.privateKey, { network: net })
    const address = payments.p2pkh({ pubkey: key.publicKey, network: net }).address
    if (!address) throw new Error('Could not derive the address.')
    return {
      publicKey: Buffer.from(Uint8Array.from(key.publicKey)),
      address,
      network: net,
      sign(hash: Buffer) {
        return Buffer.from(Uint8Array.from(key.sign(hash)))
      },
    }
  } finally {
    seed.fill(0)
  }
}

const SIGHASH_ALL = Transaction.SIGHASH_ALL
/** Sale inputs. The library's other transactions use SIGHASH_ALL. */
const SIGHASH_SINGLE_ANYONECANPAY = Transaction.SIGHASH_SINGLE | Transaction.SIGHASH_ANYONECANPAY

/**
 * SIGHASH_ALL, or the sale type when that input has an output at its index.
 * Anything else is refused before a signature is made.
 */
export function sighashToSign(
  type: number | undefined,
  index: number,
  outputCount: number,
): number {
  if (type === undefined || type === SIGHASH_ALL) return SIGHASH_ALL
  if (type === SIGHASH_SINGLE_ANYONECANPAY) {
    if (index >= outputCount) {
      throw new Error(
        `Input ${index} has no output at its index. This wallet does not sign that.`,
      )
    }
    return SIGHASH_SINGLE_ANYONECANPAY
  }
  throw new Error('This wallet does not sign that signature type.')
}

/** Plain words for a signature that does not cover the whole transaction. */
export function sighashNote(type: number | undefined, index: number): string | undefined {
  if (type !== SIGHASH_SINGLE_ANYONECANPAY) return undefined
  return `This signature covers only input ${index} and output ${index}. Other inputs and outputs can change.`
}

export function signListedInputs(options: {
  psbt: string
  indexes: number[]
  signer: PsbtSigner
  network: Network
  previous: Record<number, string>
}): string {
  init()
  const psbt = Psbt.fromBase64(options.psbt, { network: options.network })
  for (const index of options.indexes) {
    const hex = options.previous[index]
    if (!hex) throw new Error(`Missing previous transaction for input ${index}.`)
    const sighash = sighashToSign(
      psbt.data.inputs[index]?.sighashType,
      index,
      psbt.txOutputs.length,
    )
    const input = psbt.data.inputs[index]
    if (!input?.nonWitnessUtxo) {
      psbt.updateInput(index, { nonWitnessUtxo: Buffer.from(hex, 'hex') })
    }
    psbt.signInput(index, options.signer, [sighash])
  }
  return psbt.toBase64()
}
