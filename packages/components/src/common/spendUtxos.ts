import { Computer, Transaction } from '@bitcoin-computer/lib'
import { address as bAddress, networks } from '@bitcoin-computer/nakamotojs'
import { canSignLocally } from '../provider/computer'

async function listSpendableUtxos(computer: Computer, modSpecs: string[]) {
  const utxos = await computer.getUTXOs({
    address: computer.getAddress(),
    verbosity: 1,
    isObject: false,
  })

  const modUtxosArrays = await Promise.all(
    modSpecs.map((mod) =>
      computer.getUTXOs({
        publicKey: computer.getPublicKey(),
        mod,
        verbosity: 1,
      }),
    ),
  )
  const allModUtxos = modUtxosArrays.flat()

  const totalSatoshis =
    utxos.reduce((acc, u) => acc + u.satoshis, 0n) +
    allModUtxos.reduce((acc, u) => acc + u.satoshis, 0n)

  return { utxos, allModUtxos, totalSatoshis }
}

/** Sum of satoshis in wallet address UTXOs plus mod UTXOs (same set used by {@link signAndBroadcastSpendUtxos}). */
export async function getSpendableUtxosTotalSatoshis(
  computer: Computer,
  modSpecs: string[],
): Promise<bigint> {
  const { totalSatoshis } = await listSpendableUtxos(computer, modSpecs)
  return totalSatoshis
}

export type SignAndBroadcastSpendUtxosOptions = {
  computer: Computer
  modSpecs: string[]
  /** When set (non-empty after trim), sends to this address (with change to self, unless `sendMax`). */
  toAddress?: string
  /** Required when `toAddress` is set and `sendMax` is not true. Ignored when consolidating or sendMax. */
  amountSatoshis?: bigint
  /** Send entire balance minus fees/dust to `toAddress` (single output, no change). */
  sendMax?: boolean
}

// BIP141 witness program: OP_0 or OP_1..OP_16, then a 2..40 byte push.
function isWitnessProgram(script: Buffer): boolean {
  if (script.length < 4 || script.length > 42) return false
  const version = script[0]
  const programLength = script[1]
  if (programLength !== script.length - 2 || programLength < 2 || programLength > 40) return false
  return version === 0x00 || (version >= 0x51 && version <= 0x60)
}

/**
 * Builds a transaction from wallet + mod UTXOs, signs, and broadcasts.
 * If `toAddress` is empty/omitted, consolidates everything into one output to this wallet (minus the fee).
 * `estimateFee` includes one extra output to this wallet, so the fee is read before that output is added.
 * A signature can be a few bytes longer than that estimate. Change, or the send-max output, is reduced to cover the signed size when it stays above the dust limit.
 * @returns Broadcast transaction id when available.
 */
export async function signAndBroadcastSpendUtxos(
  options: SignAndBroadcastSpendUtxosOptions,
): Promise<string | undefined> {
  const { computer, modSpecs } = options
  const trimmedTo = options.toAddress?.trim() ?? ''
  const hasRecipient = trimmedTo.length > 0
  const sendMax = Boolean(options.sendMax)

  if (hasRecipient && !sendMax) {
    if (options.amountSatoshis === undefined || options.amountSatoshis <= 0n) {
      throw new Error('amountSatoshis is required and must be positive when sending to an address')
    }
  }
  if (sendMax && !hasRecipient) {
    throw new Error('toAddress is required when sendMax is true')
  }

  const {
    utxos,
    allModUtxos,
    totalSatoshis: totalInput,
  } = await listSpendableUtxos(computer, modSpecs)

  const tx = new Transaction()

  utxos.forEach((utxo) => {
    const prevHash = Buffer.from(utxo.rev.split(':')[0], 'hex').reverse()
    tx.addInput(prevHash, Number(utxo.rev.split(':')[1]))
  })

  allModUtxos.forEach((utxo) => {
    const prevHash = Buffer.from(utxo.rev.split(':')[0], 'hex').reverse()
    tx.addInput(prevHash, Number(utxo.rev.split(':')[1]))
  })

  if (totalInput <= 0n) {
    throw new Error('No spendable UTXOs to include in the transaction.')
  }

  const networkObj = networks.getNetwork(computer.getChain(), computer.getNetwork())
  const changeScript = bAddress.toOutputScript(computer.getAddress().toString(), networkObj)
  const satPerByte = BigInt(computer.getFee())
  // The flag selects the spend size. It does not inspect the script.
  const dustLimit = (script: Buffer) =>
    BigInt(computer.db.wallet.getDustThreshold(isWitnessProgram(script), script))
  // The extra output pays this wallet. Output script bytes are not discounted,
  // so a different script changes the fee by its length difference times the fee rate.
  const feeFor = async (script: Buffer) => {
    const estimated = BigInt(await computer.db.wallet.estimateFee(tx))
    return estimated + BigInt(script.length - changeScript.length) * satPerByte
  }

  if (!hasRecipient) {
    const outValue = totalInput - (await feeFor(changeScript))
    if (outValue < dustLimit(changeScript)) {
      throw new Error(
        'Balance is too low to cover network fees and the minimum output size after consolidation.',
      )
    }
    tx.addOutput(changeScript, outValue)
  } else {
    let recipientScript: Buffer
    try {
      recipientScript = bAddress.toOutputScript(trimmedTo, networkObj)
    } catch {
      throw new Error('Invalid recipient address for this network.')
    }

    if (sendMax) {
      const outValue = totalInput - (await feeFor(recipientScript))
      if (outValue < dustLimit(recipientScript)) {
        throw new Error(
          `Balance is too low to cover network fees when sending max (${computer.getChain()}).`,
        )
      }
      tx.addOutput(recipientScript, outValue)
    } else {
      const amountSatoshis = options.amountSatoshis!
      const recipientDust = dustLimit(recipientScript)
      if (amountSatoshis < recipientDust) {
        throw new Error(
          `Amount is below the minimum output size of ${recipientDust} satoshis (${computer.getChain()}).`,
        )
      }
      tx.addOutput(recipientScript, amountSatoshis)
      const changeAmount = totalInput - (await feeFor(changeScript)) - amountSatoshis
      if (changeAmount >= dustLimit(changeScript)) {
        tx.addOutput(changeScript, changeAmount)
      } else {
        // No change output. Drop the recipient so the fee's extra output stands in for it.
        tx.outs.pop()
        if (totalInput - amountSatoshis < (await feeFor(recipientScript))) {
          throw new Error(
            `Insufficient balance after fees to send this amount (${computer.getChain()}).`,
          )
        }
        tx.addOutput(recipientScript, amountSatoshis)
      }
    }
  }

  // The estimate signs different output bytes, so the real signature can be longer.
  // Take the difference from change, or from the send-max output, while it stays above dust.
  let adjustable: number | undefined
  if (!hasRecipient || sendMax) adjustable = 0
  else if (tx.outs.length > 1) adjustable = tx.outs.length - 1
  // A watch-only computer signs through the drawer. Trial signatures would open it more than once.
  if (adjustable !== undefined && canSignLocally(computer)) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const trial = tx.clone()
      await computer.sign(trial)
      const need = BigInt(trial.virtualSize()) * satPerByte
      const paid =
        totalInput -
        tx.outs.reduce((sum: bigint, output: { value: bigint }) => sum + output.value, 0n)
      if (paid >= need) break
      const output = tx.outs[adjustable]
      const reduced = (output.value as bigint) - (need - paid)
      if (reduced < dustLimit(output.script)) break
      tx.updateOutput(adjustable, { value: reduced })
    }
  }

  await computer.sign(tx)
  const txId = await computer.broadcast(tx)
  return typeof txId === 'string' ? txId : undefined
}

/** Validate that `address` is a valid output script for the computer's chain/network. */
export function isValidAddressForComputer(computer: Computer, address: string): boolean {
  const trimmed = address.trim()
  if (!trimmed) return false
  try {
    const networkObj = networks.getNetwork(computer.getChain(), computer.getNetwork())
    bAddress.toOutputScript(trimmed, networkObj)
    return true
  } catch {
    return false
  }
}
