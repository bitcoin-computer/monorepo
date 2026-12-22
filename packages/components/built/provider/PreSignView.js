import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
function isData(desc) {
    return !!desc && 'value' in desc;
}
/**
 * Enumerable own data as plain JSON.
 * Does not call toJSON, methods, or getters. A bigint becomes a decimal string.
 * A shared object is copied again. A cycle becomes null.
 */
function ownState(value, seen) {
    if (typeof value === 'bigint')
        return value.toString();
    if (value === null || typeof value !== 'object') {
        if (typeof value === 'number' && !Number.isFinite(value))
            return null;
        if (typeof value === 'function' || typeof value === 'symbol')
            return undefined;
        return value;
    }
    if (seen.has(value))
        return null;
    seen.add(value);
    try {
        if (Array.isArray(value)) {
            const out = [];
            for (let index = 0; index < value.length; index += 1) {
                const desc = Object.getOwnPropertyDescriptor(value, index);
                if (!isData(desc)) {
                    out.push(null);
                    continue;
                }
                const next = ownState(desc.value, seen);
                out.push(next === undefined ? null : next);
            }
            return out;
        }
        const out = {};
        for (const key of Object.keys(value)) {
            const desc = Object.getOwnPropertyDescriptor(value, key);
            if (!isData(desc))
                continue;
            const next = ownState(desc.value, seen);
            if (next === undefined)
                continue;
            Object.defineProperty(out, key, {
                value: next,
                enumerable: true,
                writable: true,
                configurable: true,
            });
        }
        return out;
    }
    finally {
        seen.delete(value);
    }
}
export function formatEffect(value) {
    try {
        const text = JSON.stringify(ownState(value, new WeakSet()), null, 2);
        return text ?? 'undefined';
    }
    catch {
        return String(value);
    }
}
/** A plain copy postMessage can send. A smart object and a bigint cannot travel as-is. */
export function plainJson(value) {
    return ownState(value, new WeakSet());
}
/**
 * The app's pre-sign view of encode's effect. Revisions inside the effect
 * belong to the unsigned transaction. After signing, use the signed tx's outRevs.
 */
export function PreSignView({ effect, note }) {
    return (_jsxs("section", { "data-testid": "pre-sign-effect", "aria-label": "Transaction effect", children: [note ? (_jsx("p", { className: "text-xs text-gray-500 dark:text-gray-400 mb-2 [overflow-wrap:anywhere]", children: note })) : null, _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("p", { className: "text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1", children: "effect.res" }), _jsx("pre", { className: "text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-x-auto max-h-56 whitespace-pre-wrap break-words", children: formatEffect(effect.res) })] }), _jsxs("div", { children: [_jsx("p", { className: "text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1", children: "effect.env" }), _jsx("pre", { className: "text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-x-auto max-h-40 whitespace-pre-wrap break-words", children: formatEffect(effect.env) })] })] }), _jsx("p", { className: "text-[11px] mt-2 text-gray-400 dark:text-gray-500", children: "These revisions are from the unsigned transaction. The chain records the signed transaction." })] }));
}
