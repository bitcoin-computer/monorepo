import { Transaction } from '@bitcoin-computer/lib';
import { PaymentMock } from './payment.js';
import { assertSameAsBuilt } from './utils/same-as-built.js';
import { Contract } from '@bitcoin-computer/lib';
const sighashType = Transaction.SIGHASH_SINGLE | Transaction.SIGHASH_ANYONECANPAY;
export class Sale extends Contract {
    static exec(o, p) {
        const [ownerN] = o._owners;
        const [ownerP] = p._owners;
        o.transfer(ownerP);
        p.transfer(ownerN);
        return [p, o];
    }
}
export class SaleHelper {
    constructor(computer, mod) {
        this.computer = computer;
        this.mod = mod;
    }
    async deploy() {
        this.mod = await this.computer.deploy(`export ${Sale}`);
        return this.mod;
    }
    createSaleTx(object, payment) {
        return this.computer.encode({
            exp: `Sale.exec(o, p)`,
            env: { o: object._rev, p: payment._rev },
            mocks: { p: payment },
            sighashType,
            inputIndex: 0,
            fund: false,
            mod: this.mod,
        });
    }
    async isSaleTx(tx) {
        try {
            const { exp, mod } = await this.computer.decode(tx);
            return exp === 'Sale.exec(o, p)' && mod === this.mod;
        }
        catch {
            return false;
        }
    }
    async checkSaleTx(tx, opts = {}) {
        const { exp, env, mod } = await this.computer.decode(tx);
        if (exp !== 'Sale.exec(o, p)')
            throw new Error('Unexpected expression');
        if (mod !== this.mod)
            throw new Error('Unexpected module specifier');
        if (opts.objectRev !== undefined && env.o !== opts.objectRev)
            throw new Error('Unexpected object');
        const p = opts.mock ?? new PaymentMock(tx.outs[0].value);
        env.p = p._rev;
        const mocks = { p };
        const fund = false;
        const sign = false;
        const { tx: expected, effect } = await this.computer.encode({
            exp,
            env,
            mod,
            mocks,
            fund,
            sign,
            sighashType,
        });
        if (effect.res === undefined)
            throw new Error('Unexpected result');
        if (Object.keys(effect.env).toString() !== 'o,p')
            throw new Error('Unexpected environment');
        assertSameAsBuilt(tx, expected, { otherPartyInputs: [1], otherPartyOutputs: [1] });
        return tx.outs[0].value;
    }
    static finalizeSaleTx(tx, payment, scriptPubKey) {
        const [paymentTxId, paymentIndex] = payment._rev.split(':');
        const index = parseInt(paymentIndex, 10);
        tx.updateInput(1, { txId: paymentTxId, index });
        tx.updateOutput(1, { scriptPubKey });
        return tx;
    }
}
