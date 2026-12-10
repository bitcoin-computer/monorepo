import { Transaction } from '@bitcoin-computer/lib';
import { PaymentMock } from './payment.js';
import { Contract } from '@bitcoin-computer/lib';
import { assertSameAsBuilt } from './utils/same-as-built.js';
export class OrdSale extends Contract {
    static exec(b1, b2, n, p) {
        const [ownerT] = n._owners;
        const [ownerP] = p._owners;
        n.transfer(ownerP);
        p.transfer(ownerT);
        b1.setSatoshis(b1._satoshis + b2._satoshis);
        return [b1, n, p, b2];
    }
}
export class OrdSaleHelper {
    constructor(computer, mod) {
        this.computer = computer;
        this.mod = mod;
    }
    async deploy() {
        this.mod = await this.computer.deploy(`export ${OrdSale}`);
        return this.mod;
    }
    async createSaleTx(b1Mock, b2Mock, nft, paymentMock) {
        const { SIGHASH_SINGLE, SIGHASH_ANYONECANPAY } = Transaction;
        return this.computer.encode({
            exp: `OrdSale.exec(b1, b2, nft, payment)`,
            env: { b1: b1Mock._rev, b2: b2Mock._rev, nft: nft._rev, payment: paymentMock._rev },
            mocks: { b1: b1Mock, b2: b2Mock, payment: paymentMock },
            sighashType: SIGHASH_SINGLE | SIGHASH_ANYONECANPAY,
            inputIndex: 2,
            fund: false,
            mod: this.mod,
        });
    }
    async checkSaleTx(tx, opts = {}) {
        const { exp, env, mod } = await this.computer.decode(tx);
        if (exp !== 'OrdSale.exec(b1, b2, nft, payment)')
            throw new Error('Unexpected expression');
        if (mod !== this.mod)
            throw new Error('Unexpected module specifier');
        if (opts.objectRev !== undefined && env.nft !== opts.objectRev)
            throw new Error('Unexpected object');
        if (tx.outs.length < 4)
            throw new Error('Unexpected outputs');
        const b2Satoshis = BigInt(tx.outs[3].value);
        const b1Satoshis = BigInt(tx.outs[0].value) - b2Satoshis;
        const price = BigInt(tx.outs[2].value);
        if (b1Satoshis <= 0n)
            throw new Error('Unexpected outputs');
        const mocks = {
            b1: new PaymentMock(b1Satoshis),
            b2: new PaymentMock(b2Satoshis),
            payment: new PaymentMock(price),
        };
        const { SIGHASH_SINGLE, SIGHASH_ANYONECANPAY } = Transaction;
        const { tx: expected, effect } = await this.computer.encode({
            exp,
            env: { ...env, b1: mocks.b1._rev, b2: mocks.b2._rev, payment: mocks.payment._rev },
            mocks,
            sighashType: SIGHASH_SINGLE | SIGHASH_ANYONECANPAY,
            inputIndex: 2,
            fund: false,
            sign: false,
            mod,
        });
        if (effect.res === undefined)
            throw new Error('Unexpected result');
        if (Object.keys(effect.env).toString() !== 'b1,b2,nft,payment')
            throw new Error('Unexpected environment');
        assertSameAsBuilt(tx, expected, { otherPartyInputs: [0, 1, 3], otherPartyOutputs: [0, 1, 3] });
        return price;
    }
    static finalizeSaleTx(tx, b1, b2, payment, scriptPubKey) {
        const [b1TxId, b1Index] = b1._rev.split(':');
        tx.updateInput(0, { txId: b1TxId, index: parseInt(b1Index, 10) });
        const [b2TxId, b2Index] = b2._rev.split(':');
        tx.updateInput(1, { txId: b2TxId, index: parseInt(b2Index, 10) });
        const [paymentTxId, paymentIndex] = payment._rev.split(':');
        tx.updateInput(3, { txId: paymentTxId, index: parseInt(paymentIndex, 10) });
        tx.updateOutput(0, { scriptPubKey });
        tx.updateOutput(1, { scriptPubKey });
        tx.updateOutput(3, { scriptPubKey });
        return tx;
    }
}
