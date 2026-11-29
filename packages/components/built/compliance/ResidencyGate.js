import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { hasCurrentAck, readAck, writeAck } from './ack';
import { ATTESTATION_TEXT, ATTESTATION_TITLE, ATTESTATION_VERSION, BLOCK_BODY, BLOCK_TITLE, CHECKING_BODY, CHECKING_TITLE, DATASET_ATTRIBUTION, DATASET_URL, DECLINE_BODY, } from './copy';
function DatasetAttribution() {
    return (_jsx("p", { className: "mt-8 text-sm", children: _jsx("a", { href: DATASET_URL, children: DATASET_ATTRIBUTION }) }));
}
import { decideBlocked } from './decide';
function defaultResolveBlocked() {
    return decideBlocked({ geoblock: true });
}
export function ResidencyGate({ geoblock, attestation, children, resolveBlocked = defaultResolveBlocked, }) {
    const [phase, setPhase] = useState(geoblock ? 'pending' : 'clear');
    const [ack, setAck] = useState(() => readAck());
    const [declined, setDeclined] = useState(false);
    useEffect(() => {
        if (!geoblock) {
            setPhase('clear');
            return;
        }
        let live = true;
        resolveBlocked()
            .then((blocked) => {
            if (live)
                setPhase(blocked ? 'blocked' : 'clear');
        })
            .catch(() => {
            if (live)
                setPhase('clear');
        });
        return () => {
            live = false;
        };
    }, [geoblock, resolveBlocked]);
    if (phase === 'pending') {
        return (_jsx("section", { className: "min-h-screen bg-white text-gray-900 dark:bg-gray-900 dark:text-white", children: _jsxs("div", { className: "max-w-xl mx-auto px-6 py-16", children: [_jsx("h1", { className: "text-3xl font-semibold mb-4", children: CHECKING_TITLE }), _jsx("p", { className: "text-lg leading-relaxed", children: CHECKING_BODY }), _jsx(DatasetAttribution, {})] }) }));
    }
    if (phase === 'blocked') {
        return (_jsx("section", { className: "min-h-screen bg-white text-gray-900 dark:bg-gray-900 dark:text-white", children: _jsxs("div", { className: "max-w-xl mx-auto px-6 py-16", children: [_jsx("h1", { className: "text-3xl font-semibold mb-4", children: BLOCK_TITLE }), _jsx("p", { className: "text-lg leading-relaxed", children: BLOCK_BODY }), _jsx(DatasetAttribution, {})] }) }));
    }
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
