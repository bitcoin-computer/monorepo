import { Transaction } from '@bitcoin-computer/lib';
export function assertSameAsBuilt(tx, expected, opts = {}) {
    const { otherPartyInputs = [], otherPartyOutputs = [], builderOutputs = [], funded = false, } = opts;
    const insFit = funded
        ? tx.ins.length >= expected.ins.length
        : tx.ins.length === expected.ins.length;
    if (!insFit)
        throw new Error('Unexpected inputs');
    expected.ins.forEach((want, i) => {
        if (otherPartyInputs.includes(i))
            return;
        const got = tx.ins[i];
        if (!got.hash.equals(want.hash) || got.index !== want.index)
            throw new Error('Unexpected inputs');
    });
    const outsFit = funded
        ? tx.outs.length >= expected.outs.length
        : tx.outs.length === expected.outs.length;
    if (!outsFit)
        throw new Error('Unexpected outputs');
    expected.outs.forEach((want, i) => {
        const got = tx.outs[i];
        if (got.value !== want.value)
            throw new Error('Unexpected outputs');
        const holdsObject = i < expected.ownerOutputsLength;
        const setElsewhere = otherPartyOutputs.includes(i) || builderOutputs.includes(i);
        if (holdsObject && !setElsewhere && !got.script.equals(want.script))
            throw new Error('Unexpected outputs');
    });
    const ioMap = (t) => JSON.stringify(Transaction.fromTransaction(t).ioMap);
    if (ioMap(tx) !== ioMap(expected))
        throw new Error('Unexpected ioMap');
}
