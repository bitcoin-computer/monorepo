import { DEFAULT_MAX_AGE_MS, SdnScreenError, assertClear, assertUsable, listedIn, parseList, } from './check.js';
let current = null;
/** Browser entry. Loads a JSON list the operator published. No Treasury fetch. */
export async function loadList(url = '/sdn-list.json') {
    let response;
    try {
        response = await fetch(url);
    }
    catch {
        current = null;
        throw new SdnScreenError('OFAC SDN: sanctions list is missing', 'missing');
    }
    if (!response.ok) {
        current = null;
        throw new SdnScreenError('OFAC SDN: sanctions list is missing', 'missing');
    }
    let body;
    try {
        body = await response.json();
    }
    catch {
        current = null;
        throw new SdnScreenError('OFAC SDN: sanctions list refresh failed', 'refresh-failed');
    }
    const list = parseList(body);
    if (!list) {
        current = null;
        throw new SdnScreenError('OFAC SDN: sanctions list refresh failed', 'refresh-failed');
    }
    try {
        assertUsable(list, Date.now(), list.maxAgeMs || DEFAULT_MAX_AGE_MS);
    }
    catch (error) {
        current = null;
        throw error;
    }
    current = list;
}
export function isListed(address, chain) {
    if (!current)
        throw new SdnScreenError('OFAC SDN: sanctions list is missing', 'missing');
    assertUsable(current, Date.now(), current.maxAgeMs || DEFAULT_MAX_AGE_MS);
    return listedIn(current, address, chain);
}
export function assertNotListed(address, chain) {
    if (!current)
        throw new SdnScreenError('OFAC SDN: sanctions list is missing', 'missing');
    assertClear(current, address, chain, Date.now(), current.maxAgeMs || DEFAULT_MAX_AGE_MS);
}
export { SdnScreenError };
//# sourceMappingURL=browser.js.map