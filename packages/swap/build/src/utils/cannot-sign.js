export async function assertCannotSignFrom(computer, tx, first) {
    const trial = tx.clone();
    await computer.sign(trial);
    for (let i = first; i < tx.ins.length; i += 1)
        if (signature(trial.ins[i]) !== signature(tx.ins[i]))
            throw new Error('Unexpected inputs');
}
function signature(input) {
    const witness = (input.witness ?? []).map((w) => w.toString('hex'));
    return JSON.stringify([input.script.toString('hex'), witness]);
}
