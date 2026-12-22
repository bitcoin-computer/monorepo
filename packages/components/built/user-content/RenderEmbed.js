import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useSandboxChannel } from './channel';
import { liveUserContentOrigin } from './sandbox';
import { UserContentFrame } from './UserContentFrame';
/** Runs a module render() inside the shared user-content frame. */
export function RenderEmbed({ renderSource, state, }) {
    const origin = liveUserContentOrigin();
    const { frameRef, ask } = useSandboxChannel(origin);
    const [error, setError] = useState(null);
    useEffect(() => {
        if (!origin)
            return;
        let cancelled = false;
        setError(null);
        ask('render', { renderSource, state })
            .then((data) => {
            if (cancelled || !data || typeof data !== 'object')
                return;
            const rec = data;
            if (rec.ok !== true && typeof rec.error === 'string')
                setError(rec.error);
        })
            .catch((err) => {
            if (!cancelled)
                setError(err instanceof Error ? err.message : 'The app frame failed.');
        });
        return () => {
            cancelled = true;
        };
    }, [ask, origin, renderSource, state]);
    if (!origin) {
        return (_jsx("p", { className: "text-sm text-gray-600 dark:text-gray-400", children: "Set USER_CONTENT_ORIGIN to show this app." }));
    }
    return (_jsxs("div", { className: "space-y-2", children: [error ? _jsx("p", { className: "text-sm text-red-600 dark:text-red-400", children: error }) : null, _jsx(UserContentFrame, { origin: origin, title: "App", frameRef: frameRef })] }));
}
