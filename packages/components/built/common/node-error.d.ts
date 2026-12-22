/** The node never answered. An HTTP status, including 500, is a response. */
export declare function isNodeUnreachable(error: unknown): boolean;
/** One or two lines. Undefined when this is not a down node. */
export declare function explainNodeError(error: unknown, fallbackUrl?: string): string | undefined;
export declare function userFacingError(error: unknown, fallback?: string, fallbackUrl?: string): string;
