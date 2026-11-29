/**
 * IP block list derived from DB-IP IP to City Lite (CC BY 4.0).
 * https://db-ip.com/db/lite.php
 *
 * Whole-country embargoes: Cuba (CU), Iran (IR), North Korea (KP).
 * Subnational: California, New York, and the Crimea area (DB-IP's
 * "Sebastopol City"), Donetsk, and Luhansk. Subnational IPv6 rows in this
 * lite file include large anycast prefixes, so only IPv4 is kept for those.
 * Syria is not on the August 2026 lean embargo list.
 */
export type BlockIndex = {
    v4: Array<[number, number]>;
    v6: Array<[bigint, bigint]>;
};
export declare function emptyIndex(): BlockIndex;
export declare function isBlockedLocation(country: string, stateprov: string): boolean;
export declare function parseIp(ip: string): {
    version: 4;
    value: number;
} | {
    version: 6;
    value: bigint;
} | null;
export declare function ipBlocked(ip: string, index: BlockIndex): boolean;
export declare function parseDatasetText(text: string): BlockIndex;
export declare function indexToCompact(index: BlockIndex): string;
