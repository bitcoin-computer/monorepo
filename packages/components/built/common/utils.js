import { explainNodeError } from './node-error';
export { explainNodeError, isNodeUnreachable, userFacingError } from './node-error';
const isJUndefined = (a) => typeof a === 'undefined';
const isJNull = (a) => a === null;
const isJBoolean = (a) => typeof a === 'boolean';
const isJNumber = (a) => typeof a === 'number';
const isJString = (a) => typeof a === 'string';
const isJSymbol = (a) => typeof a === 'symbol';
const isJBigInt = (a) => typeof a === 'bigint';
const isJBasic = (a) => isJNull(a) ||
    isJUndefined(a) ||
    isJNumber(a) ||
    isJString(a) ||
    isJBoolean(a) ||
    isJSymbol(a) ||
    isJBigInt(a);
const isJObject = (a) => !isJBasic(a) && !Array.isArray(a);
const isJArray = (a) => !isJBasic(a) && Array.isArray(a);
const objectEntryMap = (g) => (object) => Object.fromEntries(Object.entries(object).map(g));
const objectMap = (f) => (object) => objectEntryMap(([key, value]) => [key, f(value)])(object);
export const jsonMap = (g) => (json) => {
    if (isJBasic(json))
        return g(json);
    if (isJArray(json))
        return g(json.map(jsonMap(g)));
    if (isJObject(json))
        return g(objectMap(jsonMap(g))(json));
    throw new Error('Unsupported type');
};
export const strip = (value) => {
    if (isJBasic(value))
        return value;
    if (isJArray(value))
        return value.map(strip);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { _id, _root, _rev, _satoshis, _owners, ...rest } = value;
    return rest;
};
// https://github.com/GoogleChromeLabs/jsbi/issues/30
export const toObject = (obj) => JSON.stringify(obj, (key, value) => (typeof value === 'bigint' ? value.toString() : value), 2);
export const capitalizeFirstLetter = (string) => string.charAt(0).toUpperCase() + string.slice(1);
export function isValidRevString(outId) {
    return /^[0-9A-Fa-f]{64}:\d+$/.test(outId);
}
export function isValidRev(value) {
    return typeof value === 'string' && isValidRevString(value);
}
export const sleep = (ms) => new Promise((resolve) => {
    setTimeout(resolve, ms);
});
const SPENT_INPUT_RE = /bad-txns-inputs-missingorspent|missingorspent|missing-inputs/i;
const OLD_REVISION_MESSAGE = 'This revision is already spent. Are you trying to update an old revision? Open the latest revision and try again.';
function collectErrorFragments(error, depth = 0, acc = []) {
    if (error == null || depth > 5)
        return acc;
    if (typeof error === 'string') {
        acc.push(error);
        const trimmed = error.trim();
        if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
                collectErrorFragments(JSON.parse(trimmed), depth + 1, acc);
            }
            catch {
                // not JSON
            }
        }
        return acc;
    }
    if (typeof error !== 'object')
        return acc;
    const obj = error;
    if (typeof obj.message === 'string' || typeof obj.message === 'object') {
        collectErrorFragments(obj.message, depth + 1, acc);
    }
    if (obj.error != null)
        collectErrorFragments(obj.error, depth + 1, acc);
    if (obj.response != null)
        collectErrorFragments(obj.response, depth + 1, acc);
    if (obj.data != null)
        collectErrorFragments(obj.data, depth + 1, acc);
    return acc;
}
/** True when bitcoind rejected the tx because inputs were already spent (typical of calling a method on an old revision). */
export function isMissingOrSpentError(error) {
    return collectErrorFragments(error).some((s) => SPENT_INPUT_RE.test(s));
}
export const getErrorMessage = (error) => {
    const down = explainNodeError(error);
    if (down)
        return down;
    if (isMissingOrSpentError(error))
        return OLD_REVISION_MESSAGE;
    if (error?.name === 'MissingSignatureError' ||
        error?.response?.data?.error ===
            'mandatory-script-verify-flag-failed (Operation not valid with the current stack size)')
        return 'You are not authorized to make changes to this smart object';
    if (error?.response?.data?.error)
        return error?.response?.data?.error;
    return error.message ? error.message : 'Error occurred';
};
export function getEnv(name) {
    return ((typeof process !== 'undefined' && process.env[`REACT_APP_${name}`]) ||
        (import.meta.env && import.meta.env[`VITE_${name}`]));
}
/** BIP32 path accepted by the login form and by nakamotojs. */
export const BIP32_PATH_PATTERN = /^(m\/)?(\d+'?\/)*\d+'?$/;
const CHAINS = new Set(['LTC', 'BTC', 'DOGE', 'PEPE', 'WOJAK']);
const NETWORKS = new Set(['testnet', 'mainnet', 'regtest']);
/** Reject null, empty, and the string "undefined"/"null" that localStorage.setItem produces. */
export function asNonEmpty(value) {
    if (typeof value !== 'string')
        return undefined;
    const s = value.trim();
    if (!s || s === 'undefined' || s === 'null')
        return undefined;
    return s;
}
export function validPath(value) {
    const s = asNonEmpty(value);
    if (!s || !BIP32_PATH_PATTERN.test(s))
        return undefined;
    return s;
}
export function validChain(value) {
    const s = asNonEmpty(value);
    if (!s || !CHAINS.has(s))
        return undefined;
    return s;
}
export function validNetwork(value) {
    const s = asNonEmpty(value);
    if (!s || !NETWORKS.has(s))
        return undefined;
    return s;
}
export function validUrl(value) {
    return asNonEmpty(value);
}
export function validModuleStorageType(value) {
    const s = asNonEmpty(value);
    if (s === 'taproot' || s === 'multisig')
        return s;
    return undefined;
}
export function compactUndefined(obj) {
    return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null));
}
export function bigIntToStr(a) {
    if (a < 0n)
        throw new Error('Balance must be a non-negative');
    const scale = BigInt(1e8);
    const integerPart = (a / scale).toString();
    const fractionalPart = (a % scale).toString().padStart(8, '0').replace(/0+$/, '');
    return `${integerPart}.${fractionalPart || '0'}`;
}
export function strToBigInt(a) {
    // Validate number contains at most one dot and is not empty
    if ((a.match(/\./g) || []).length > 1 || a === '.' || a === '') {
        throw new Error('Invalid number');
    }
    const [integerPart, fractionalPart = ''] = a.split('.');
    // Validate integer and fractional part contains only digits (or is empty)
    if (!/^\d*$/.test(integerPart) || !/^\d*$/.test(fractionalPart)) {
        throw new Error('Invalid number');
    }
    const paddedFractionalPart = fractionalPart.padEnd(8, '0').slice(0, 8);
    const totalSatoshisStr = integerPart + paddedFractionalPart;
    return BigInt(totalSatoshisStr);
}
