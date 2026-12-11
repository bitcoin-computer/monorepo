import { Buffer } from 'buffer'
import { initEccLib, Psbt, Transaction, type Network } from '@bitcoin-computer/nakamotojs'
import * as ecc from '@bitcoin-computer/secp256k1'

let ready = false

export function initPsbtEcc(): void {
  if (ready) return
  initEccLib(ecc)
  ready = true
}

/** Unsigned transaction hex to a base64 PSBT. Previous outputs are added by the wallet. */
export function txHexToPsbt(txHex: string, network: Network): string {
  initPsbtEcc()
  const tx = Transaction.fromHex(txHex)
  const psbt = new Psbt({ network })
  psbt.version = tx.version
  psbt.locktime = tx.locktime
  for (const input of tx.ins) {
    psbt.addInput({
      hash: input.hash,
      index: input.index,
      sequence: input.sequence,
    })
  }
  for (const output of tx.outs) {
    psbt.addOutput({
      script: output.script,
      value: Number(output.value),
    })
  }
  return psbt.toBase64()
}

export function finalizePsbt(psbtBase64: string, network: Network): { hex: string; txId: string } {
  initPsbtEcc()
  const tx = Psbt.fromBase64(psbtBase64, { network }).finalizeAllInputs().extractTransaction()
  return { hex: tx.toHex(), txId: tx.getId() }
}

/** True when the PSBT spends and pays the same outputs as this unsigned transaction. */
export function sameUnsignedTransaction(psbtBase64: string, txHex: string, network: Network): boolean {
  initPsbtEcc()
  const psbt = Psbt.fromBase64(psbtBase64, { network })
  const tx = Transaction.fromHex(txHex)
  if (tx.ins.length !== psbt.txInputs.length || tx.outs.length !== psbt.txOutputs.length) return false
  for (let i = 0; i < tx.ins.length; i += 1) {
    const left = Buffer.from(tx.ins[i].hash).toString('hex')
    const right = Buffer.from(psbt.txInputs[i].hash).toString('hex')
    if (left !== right || tx.ins[i].index !== psbt.txInputs[i].index) return false
  }
  for (let i = 0; i < tx.outs.length; i += 1) {
    if (!tx.outs[i].script.equals(psbt.txOutputs[i].script)) return false
    if (BigInt(tx.outs[i].value) !== BigInt(psbt.txOutputs[i].value)) return false
  }
  return true
}

export type PsbtCover =
  | { ok: false }
  | {
      ok: true
      extraInputs: { txid: string; vout: number }[]
      extraOutputs: { script: Buffer }[]
    }

function sequenceOf(value: number | undefined): number {
  return value === undefined ? 0xffffffff : value
}

function txidOf(hash: Buffer): string {
  return Buffer.from(hash).reverse().toString('hex')
}

/**
 * The PSBT must contain the unfunded encode, with the same version, locktime,
 * and sequences. Extra inputs and outputs are returned for the wallet to check.
 */
export function psbtCoversUnfunded(psbtBase64: string, txHex: string, network: Network): PsbtCover {
  try {
    initPsbtEcc()
    const psbt = Psbt.fromBase64(psbtBase64, { network })
    const tx = Transaction.fromHex(txHex)
    if (psbt.version !== tx.version || psbt.locktime !== tx.locktime) return { ok: false }
    const usedInputs = new Set<number>()
    for (const input of tx.ins) {
      const match = psbt.txInputs.findIndex(
        (candidate, index) =>
          !usedInputs.has(index) &&
          candidate.index === input.index &&
          Buffer.from(candidate.hash).equals(Buffer.from(input.hash)) &&
          sequenceOf(candidate.sequence) === sequenceOf(input.sequence),
      )
      if (match < 0) return { ok: false }
      usedInputs.add(match)
    }
    const extraInputs = psbt.txInputs.flatMap((input, index) =>
      usedInputs.has(index) ? [] : [{ txid: txidOf(input.hash), vout: input.index }],
    )
    const outputs = psbt.txOutputs.map((output) => ({
      script: output.script,
      value: BigInt(output.value),
      used: false,
    }))
    for (const output of tx.outs) {
      const match = outputs.findIndex(
        (candidate) =>
          !candidate.used &&
          candidate.script.equals(output.script) &&
          candidate.value === BigInt(output.value),
      )
      if (match < 0) return { ok: false }
      outputs[match].used = true
    }
    return {
      ok: true,
      extraInputs,
      extraOutputs: outputs.filter((output) => !output.used).map((output) => ({ script: output.script })),
    }
  } catch {
    return { ok: false }
  }
}
