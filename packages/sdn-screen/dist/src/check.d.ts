export declare const SOURCE_URL = "https://www.treasury.gov/ofac/downloads/sanctions/1.0/sdn_advanced.xml";
/** One missed daily refresh still screens. Two missed days refuse. */
export declare const DEFAULT_MAX_AGE_MS: number;
/** Same tickers as the vendored parser's POSSIBLE_ASSETS. LTC is required. */
export declare const OFAC_ASSETS: readonly ["XBT", "ETH", "XMR", "LTC", "ZEC", "DASH", "BTG", "ETC", "BSV", "BCH", "XVG", "USDT", "XRP", "ARB", "BSC", "USDC", "TRX", "SOL"];
export type SdnList = {
    sourceUrl: string;
    publishDate: string | null;
    sha256: string;
    refreshedAt: string;
    maxAgeMs: number;
    ok: boolean;
    error?: string;
    chains: Record<string, string[]>;
};
export type SdnFailureCode = 'listed' | 'missing' | 'stale' | 'refresh-failed';
export declare class SdnScreenError extends Error {
    readonly code: SdnFailureCode;
    constructor(message: string, code: SdnFailureCode);
}
/** OFAC records Bitcoin as XBT. Project chain codes pass through otherwise. */
export declare function ofacAsset(chain: string): string;
export declare function normalizeAddress(address: string, asset: string): string;
export declare function parseList(value: unknown): SdnList | null;
/** Output script for a payment address. Null when the chain has no script form. */
export declare function outputScript(address: string, asset: string): Buffer | null;
/** Output scripts of one chain, built once for the loaded list. */
export declare function listedScripts(list: SdnList, chain: string): Set<string>;
export declare function assertUsable(list: SdnList, now: number, maxAgeMs: number): void;
export declare function listedIn(list: SdnList, address: string, chain: string): boolean;
export declare function assertClear(list: SdnList, address: string, chain: string, now: number, maxAgeMs: number): void;
