/** Origin-checked provider messages. Shaped like Sats Connect signPsbt. */
export const PROVIDER_CHANNEL = 'bc-wallet-provider';
export const DRAWER_PATH = '/drawer';
export const DECLINED = 'The request was declined.';
export const CLOSED = 'The wallet was closed.';
export function isRecord(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
export function parseRequest(data) {
    if (!isRecord(data))
        return undefined;
    if (data.channel !== PROVIDER_CHANNEL)
        return undefined;
    if (typeof data.id !== 'string' || data.id.length === 0)
        return undefined;
    if (data.method !== 'getAddresses' &&
        data.method !== 'signPsbt' &&
        data.method !== 'disconnect' &&
        data.method !== 'close')
        return undefined;
    return {
        channel: PROVIDER_CHANNEL,
        id: data.id,
        method: data.method,
        params: isRecord(data.params) ? data.params : undefined,
    };
}
export function parentOrigins(frameAncestors) {
    const origins = [];
    for (const part of frameAncestors.split(/\s+/)) {
        if (!part || part === 'none' || part === "'none'")
            continue;
        try {
            const origin = new URL(part).origin;
            if (origin && origin !== 'null')
                origins.push(origin);
        }
        catch {
            // Not a URL. Skip it.
        }
    }
    return origins;
}
export function originAllowed(origin, frameAncestors) {
    return parentOrigins(frameAncestors).includes(origin);
}
export function indexesForAddress(signInputs, address) {
    if (!signInputs || typeof signInputs !== 'object')
        return undefined;
    const listed = signInputs[address];
    if (!Array.isArray(listed) || listed.length === 0)
        return undefined;
    if (!listed.every((index) => Number.isInteger(index) && index >= 0))
        return undefined;
    return listed;
}
