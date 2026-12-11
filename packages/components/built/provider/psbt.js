import { Buffer } from 'buffer';
import { initEccLib, Psbt, Transaction } from '@bitcoin-computer/nakamotojs';
import * as ecc from '@bitcoin-computer/secp256k1';
let ready = false;
export function initPsbtEcc() {
    if (ready)
        return;
    initEccLib(ecc);
    ready = true;
}
/** Unsigned transaction hex to a base64 PSBT. Previous outputs are added by the wallet. */
export function txHexToPsbt(txHex, network) {
    initPsbtEcc();
    const tx = Transaction.fromHex(txHex);
    const psbt = new Psbt({ network });
    for (const input of tx.ins) {
        psbt.addInput({
            hash: input.hash,
            index: input.index,
            sequence: input.sequence,
        });
    }
    for (const output of tx.outs) {
        psbt.addOutput({
            script: output.script,
            value: Number(output.value),
        });
    }
    return psbt.toBase64();
}
export function finalizePsbt(psbtBase64, network) {
    initPsbtEcc();
    const tx = Psbt.fromBase64(psbtBase64, { network }).finalizeAllInputs().extractTransaction();
    return { hex: tx.toHex(), txId: tx.getId() };
}
/** True when the PSBT spends and pays the same outputs as this unsigned transaction. */
export function sameUnsignedTransaction(psbtBase64, txHex, network) {
    initPsbtEcc();
    const psbt = Psbt.fromBase64(psbtBase64, { network });
    const tx = Transaction.fromHex(txHex);
    if (tx.ins.length !== psbt.txInputs.length || tx.outs.length !== psbt.txOutputs.length)
        return false;
    for (let i = 0; i < tx.ins.length; i += 1) {
        const left = Buffer.from(tx.ins[i].hash).toString('hex');
        const right = Buffer.from(psbt.txInputs[i].hash).toString('hex');
        if (left !== right || tx.ins[i].index !== psbt.txInputs[i].index)
            return false;
    }
    for (let i = 0; i < tx.outs.length; i += 1) {
        if (!tx.outs[i].script.equals(psbt.txOutputs[i].script))
            return false;
        if (BigInt(tx.outs[i].value) !== BigInt(psbt.txOutputs[i].value))
            return false;
    }
    return true;
}
