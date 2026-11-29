import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
import { hasCurrentAck, readAck, writeAck } from './ack';
import { ATTESTATION_TEXT, ATTESTATION_TITLE, ATTESTATION_VERSION, DECLINE_BODY } from './copy';
export function ResidencyGate({ attestation, children, }) {
    const [ack, setAck] = useState(() => readAck());
    const [declined, setDeclined] = useState(false);
    if (attestation && !hasCurrentAck(ack)) {
        return (_jsx("section", { className: "min-h-screen bg-white text-gray-900 dark:bg-gray-900 dark:text-white", children: _jsxs("div", { className: "max-w-xl mx-auto px-6 py-16", children: [_jsx("h1", { className: "text-3xl font-semibold mb-4", children: ATTESTATION_TITLE }), _jsx("p", { className: "text-lg leading-relaxed", children: ATTESTATION_TEXT }), declined ? _jsx("p", { className: "mt-4 text-lg", children: DECLINE_BODY }) : null, _jsxs("div", { className: "mt-8 flex gap-3", children: [_jsx("button", { type: "button", className: "px-4 py-2 rounded bg-gray-900 text-white dark:bg-white dark:text-gray-900", onClick: () => {
                                    const next = { version: ATTESTATION_VERSION, timestamp: new Date().toISOString() };
                                    writeAck(next);
                                    setAck(next);
                                    setDeclined(false);
                                }, children: "I confirm" }), _jsx("button", { type: "button", className: "px-4 py-2 rounded border border-gray-400", onClick: () => setDeclined(true), children: "Decline" })] })] }) }));
    }
    return children;
}
