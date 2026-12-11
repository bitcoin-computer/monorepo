/** Shared sandbox policy for playground and render() embeds. */
export declare const USER_CONTENT_SANDBOX = "allow-scripts";
export declare const USER_CONTENT_MESSAGE = "bc-user-content";
export declare const SANDBOX_PATH = "/sandbox.html";
export type ClassInspect = {
    ok: true;
    classSource: string;
    name: string;
} | {
    ok: false;
    error: string;
};
/** Origin only. The hostname comes from config, never from a built-in default. */
export declare function readUserContentOrigin(env: Record<string, string | undefined>): string | undefined;
/** Runtime config wins, then the process env, then the Vite build value. */
export declare function liveUserContentOrigin(): string | undefined;
export declare function sandboxSrc(origin: string): string;
/**
 * A frame without allow-same-origin has an opaque origin. The browser reports
 * that origin as the string "null". A message from any other origin is refused,
 * including the user-content host itself (that would mean the sandbox was off).
 */
export declare function isOpaqueSandboxEvent(event: {
    source: unknown;
    origin: string;
}, frame: unknown): boolean;
export declare function plainClassResult(data: unknown): ClassInspect;
/** Builds the encode expression from plain strings. It does not evaluate them. */
export declare function classExpression(classSource: string, name: string, args: string): string;
/** Reads render's source. Does not call it. */
export declare function renderSourceOf(value: unknown): string | undefined;
/** JSON data for the frame. Functions and cycles are dropped. */
export declare function plainData(value: unknown): Record<string, unknown>;
