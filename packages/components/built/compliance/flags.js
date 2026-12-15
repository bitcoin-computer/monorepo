/** `true` / `1` and `false` / `0` are explicit. Anything else uses the hosted default. */
export function envFlag(value, whenUnset) {
    if (value === 'true' || value === '1')
        return true;
    if (value === 'false' || value === '0')
        return false;
    return whenUnset;
}
