import { type SdnList } from './check.js';
export declare function listPath(): string;
export declare function configuredMaxAgeMs(): number;
/** Node reads SDN_LIST_PATH. The optional argument is the browser list URL. */
export declare function loadList(_source?: string): SdnList;
/** True when the address is on the loaded list. Throws when the list cannot be used. */
export declare function isListed(address: string, chain: string): boolean;
/** Refuses a listed address, a missing list, a stale list, or a failed refresh. */
export declare function assertNotListed(address: string, chain: string): void;
export type RefreshOptions = {
    /** Local XML. Omit to download the official file. Tests always pass this. */
    xmlPath?: string;
    outPath?: string;
    assets?: readonly string[];
};
/**
 * Parse an official (or fixture) XML and store the per-chain sets plus
 * source URL, publish date, SHA-256, and refresh time. A failed fetch or
 * parse records ok:false so later checks refuse.
 */
export declare function refresh(options?: RefreshOptions): Promise<SdnList>;
