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
    psbt.version = tx.version;
    psbt.locktime = tx.locktime;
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
function sequenceOf(value) {
    return value === undefined ? 0xffffffff : value;
}
function txidOf(hash) {
    return Buffer.from(hash).reverse().toString('hex');
}
/**
 * The PSBT's first inputs and outputs must be the unfunded encode, in order,
 * with the same version, locktime, and sequences. Funding and change come after.
 */
export function psbtCoversUnfunded(psbtBase64, txHex, network) {
    try {
        initPsbtEcc();
        const psbt = Psbt.fromBase64(psbtBase64, { network });
        const tx = Transaction.fromHex(txHex);
        if (psbt.version !== tx.version || psbt.locktime !== tx.locktime)
            return { ok: false };
        if (psbt.txInputs.length < tx.ins.length || psbt.txOutputs.length < tx.outs.length)
            return { ok: false };
        for (let i = 0; i < tx.ins.length; i += 1) {
            const candidate = psbt.txInputs[i];
            const input = tx.ins[i];
            if (candidate.index !== input.index ||
                !Buffer.from(candidate.hash).equals(Buffer.from(input.hash)) ||
                sequenceOf(candidate.sequence) !== sequenceOf(input.sequence)) {
                return { ok: false };
            }
        }
        for (let i = 0; i < tx.outs.length; i += 1) {
            const output = psbt.txOutputs[i];
            const expected = tx.outs[i];
            if (!output.script.equals(expected.script))
                return { ok: false };
            if (BigInt(output.value) !== BigInt(expected.value))
                return { ok: false };
        }
        return {
            ok: true,
            extraInputs: psbt.txInputs.slice(tx.ins.length).map((input) => ({
                txid: txidOf(input.hash),
                vout: input.index,
            })),
            extraOutputs: psbt.txOutputs.slice(tx.outs.length).map((output) => ({ script: output.script })),
        };
    }
    catch {
        return { ok: false };
    }
}
