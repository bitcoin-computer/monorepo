import { type BlockIndex } from './geo';
/** Used only when the static host cannot see the visitor IP. Not stored. */
export declare const DEFAULT_IP_ECHO = "https://api.ipify.org?format=json";
export declare const ACCESS_PATH = "/__compliance/access";
export declare const DATASET_PATH = "/geo-blocked.txt.gz";
export declare function resetHostedIndexCache(): void;
export declare function readEchoIp(text: string): string;
export declare function gunzipText(bytes: Uint8Array): Promise<string>;
export declare function loadHostedIndex(fetchImpl: typeof fetch, url?: string): Promise<BlockIndex>;
/**
 * Same-origin `/__compliance/access` wins (Vite dev and preview).
 * A static host has no such route, so the page learns its own IP and looks
 * that IP up in the dataset shipped with the build. Failure to resolve is
 * not a block.
 */
export declare function decideBlocked(options: {
    geoblock: boolean;
    fetchImpl?: typeof fetch;
    ipEchoUrl?: string | null;
    datasetUrl?: string;
}): Promise<boolean>;
