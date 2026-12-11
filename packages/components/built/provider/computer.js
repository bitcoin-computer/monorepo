import { Buffer } from 'buffer';
import { Computer } from '@bitcoin-computer/lib';
import { networks, payments, Psbt } from '@bitcoin-computer/nakamotojs';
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
            : transaction.ins
                .map((_, index) => index)
                .filter((index) => !transaction.ins[index].hash.every((byte) => byte === 0));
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
