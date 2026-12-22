import { Buffer } from 'buffer';
import { Computer } from '@bitcoin-computer/lib';
import { crypto, networks, payments, Psbt, script, Transaction } from '@bitcoin-computer/nakamotojs';
import { initPsbtEcc, txHexToPsbt } from './psbt';
/**
 * A public key with no known secret. It exists so a watch-only Computer
 * does not generate a mnemonic. It is not a user key.
 */
export const WATCH_PUBLIC_KEY = '020a6ece486f4e8ccbba59b689bbfb99a8dd6b49db498c6991d6845e002b5ddf8f';
export function watchAddress(chain, network) {
    const net = networks.getNetwork(chain, network);
    const address = payments.p2pkh({
        pubkey: Buffer.from(WATCH_PUBLIC_KEY, 'hex'),
        network: net,
    }).address;
    if (!address)
        throw new Error('Could not derive the watch-only address.');
    return address;
}
export function watchOnlyComputer(config) {
    return new Computer({
        address: watchAddress(config.CHAIN, config.NETWORK),
        publicKey: WATCH_PUBLIC_KEY,
        chain: config.CHAIN,
        network: config.NETWORK,
        url: config.NODE_URL,
    });
}
function isPlaceholderHash(hash) {
    return hash.length === 32 && hash.every((byte) => byte === 0);
}
/** The same bytes nakamotojs accepts before it will sign: the key, its hash, or the x-only key. */
export function outputScriptPaysKey(outputScript, publicKey) {
    const hash = Buffer.from(crypto.hash160(publicKey));
    const xOnly = publicKey.subarray(1, 33);
    const decompiled = script.decompile(outputScript);
    if (!decompiled)
        return false;
    return decompiled.some((element) => {
        if (typeof element === 'number')
            return false;
        return element.equals(publicKey) || element.equals(hash) || element.equals(xOnly);
    });
}
/**
 * Inputs wallet.sign would sign when no inputIndex is given: skip placeholders,
 * and skip a previous output this key cannot spend. The others stay as they are.
 */
export async function indexesWalletCanSpend(ins, publicKeyHex, outputScriptAt) {
    const publicKey = Buffer.from(publicKeyHex, 'hex');
    const indexes = [];
    for (let index = 0; index < ins.length; index += 1) {
        const input = ins[index];
        if (isPlaceholderHash(input.hash))
            continue;
        const txid = Buffer.from(input.hash).reverse().toString('hex');
        const outputScript = await outputScriptAt(txid, input.index);
        if (outputScriptPaysKey(outputScript, publicKey))
            indexes.push(index);
    }
    return indexes;
}
/**
 * Library encode and Computer.sign both call wallet.sign. A watch-only computer
 * has no key, so the call opens the drawer and copies the signature back.
 */
function installDrawerSigner(computer, config, signPsbt) {
    const wallet = computer.db.wallet;
    if (!wallet)
        return;
    wallet.sign = async (transaction, opts = {}) => {
        initPsbtEcc();
        const network = networks.getNetwork(config.CHAIN, config.NETWORK);
        const base = Psbt.fromBase64(txHexToPsbt(transaction.toHex(), network), { network });
        const indexes = typeof opts.inputIndex === 'number'
            ? [opts.inputIndex]
            : await indexesWalletCanSpend(transaction.ins, computer.getPublicKey(), async (txid, vout) => {
                const hex = (await computer.getRawTransaction(txid)).trim();
                const prev = Transaction.fromHex(hex);
                const output = prev.outs[vout];
                if (!output)
                    throw new Error(`Missing previous output ${txid}:${vout}.`);
                return output.script;
            });
        if (indexes.length === 0)
            return;
        if (opts.sighashType !== undefined) {
            for (const index of indexes)
                base.updateInput(index, { sighashType: opts.sighashType });
        }
        const signed = await signPsbt({
            psbt: base.toBase64(),
            signInputs: indexes,
            broadcast: false,
        });
        const psbt = Psbt.fromBase64(signed.psbt, { network });
        for (const index of indexes) {
            psbt.finalizeInput(index);
            const script = psbt.data.inputs[index]?.finalScriptSig;
            if (!script)
                throw new Error('The wallet did not sign the input.');
            transaction.ins[index].script = script;
        }
    };
}
export function computerForSession(config, session) {
    if (session?.connected && session.address && session.publicKey) {
        const computer = new Computer({
            address: session.address,
            publicKey: session.publicKey,
            chain: config.CHAIN,
            network: config.NETWORK,
            url: config.NODE_URL,
        });
        if (session.signPsbt)
            installDrawerSigner(computer, config, session.signPsbt);
        return computer;
    }
    return watchOnlyComputer(config);
}
/** True when this computer holds a private key. Watch-only computers throw. */
export function canSignLocally(computer) {
    try {
        computer.getPrivateKey();
        return true;
    }
    catch {
        return false;
    }
}
