/**
 * Talks to one sandboxed frame. Messages are accepted only from that frame's
 * window, and only when the browser reports an opaque origin.
 * postMessage uses "*" because an opaque origin does not match the https origin.
 */
export declare function useSandboxChannel(origin: string | undefined): {
    frameRef: import("react").RefObject<HTMLIFrameElement | null>;
    ask: (action: string, body: Record<string, unknown>) => Promise<unknown>;
};
