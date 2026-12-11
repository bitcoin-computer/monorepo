import { Buffer } from 'buffer'
import { BIP32Factory } from 'bip32'
import * as bip39 from 'bip39'
import { ECPairFactory } from 'ecpair'
import * as ecc from '@bitcoin-computer/secp256k1'
import { getPath, initEccLib, networks, payments, Psbt, type Network } from '@bitcoin-computer/nakamotojs'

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
    const input = psbt.data.inputs[index]
    if (!input?.nonWitnessUtxo) {
      psbt.updateInput(index, { nonWitnessUtxo: Buffer.from(hex, 'hex') })
    }
    // nakamotojs rejects a PSBT sighash that is not in this list. Sale inputs are not SIGHASH_ALL.
    const sighash = input?.sighashType
    psbt.signInput(index, options.signer, sighash ? [sighash] : undefined)
  }
  return psbt.toBase64()
}
