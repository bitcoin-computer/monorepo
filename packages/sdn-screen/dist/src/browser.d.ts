import { SdnScreenError } from './check.js';
/** Browser entry. Loads a JSON list the operator published. No Treasury fetch. */
export declare function loadList(url?: string): Promise<void>;
export declare function isListed(address: string, chain: string): boolean;
export declare function assertNotListed(address: string, chain: string): void;
export { SdnScreenError };
