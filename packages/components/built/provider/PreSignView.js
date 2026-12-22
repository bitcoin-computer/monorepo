import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
function jsonReplacer(_key, item) {
    return typeof item === 'bigint' ? item.toString() : item;
}
export function formatEffect(value) {
    try {
        const text = JSON.stringify(value, jsonReplacer, 2);
        return text ?? 'undefined';
    }
    catch {
        return String(value);
    }
}
/** A structured-clone copy. postMessage cannot send a smart object or a bigint. */
export function plainJson(value) {
    const text = JSON.stringify(value, jsonReplacer);
    if (text === undefined)
        return undefined;
    return JSON.parse(text);
}
/**
 * The app's pre-sign view of encode's effect. Revisions inside the effect
 * belong to the unsigned transaction. After signing, use the signed tx's outRevs.
 */
export function PreSignView({ effect, note }) {
    return (_jsxs("section", { "data-testid": "pre-sign-effect", "aria-label": "Transaction effect", children: [note ? (_jsx("p", { className: "text-xs text-gray-500 dark:text-gray-400 mb-2 [overflow-wrap:anywhere]", children: note })) : null, _jsxs("div", { className: "space-y-3", children: [_jsxs("div", { children: [_jsx("p", { className: "text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1", children: "effect.res" }), _jsx("pre", { className: "text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-x-auto max-h-56 whitespace-pre-wrap break-words", children: formatEffect(effect.res) })] }), _jsxs("div", { children: [_jsx("p", { className: "text-[11px] font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400 mb-1", children: "effect.env" }), _jsx("pre", { className: "text-xs font-mono p-2.5 rounded-md text-gray-800 dark:text-gray-100 bg-slate-50 dark:bg-gray-900 border border-gray-100 dark:border-gray-700 overflow-x-auto max-h-40 whitespace-pre-wrap break-words", children: formatEffect(effect.env) })] })] }), _jsx("p", { className: "text-[11px] mt-2 text-gray-400 dark:text-gray-500", children: "These revisions are from the unsigned transaction. The chain records the signed transaction." })] }));
}
