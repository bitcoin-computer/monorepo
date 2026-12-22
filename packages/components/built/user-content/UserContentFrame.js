import { jsx as _jsx } from "react/jsx-runtime";
import { USER_CONTENT_SANDBOX, sandboxSrc } from './sandbox';
/** One iframe policy for the playground and for every render() embed. */
export function UserContentFrame({ origin, title, frameRef, hidden, }) {
    return (_jsx("iframe", { ref: frameRef, title: title, sandbox: USER_CONTENT_SANDBOX, src: sandboxSrc(origin), referrerPolicy: "origin", className: hidden
            ? 'absolute h-px w-px overflow-hidden border-0 p-0'
            : 'h-[32rem] w-full rounded-lg border border-gray-200 bg-white dark:border-gray-700 dark:bg-gray-950' }));
}
