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
const EMBARGOED_COUNTRIES = new Set(['CU', 'IR', 'KP']);
const BLOCKED_US_STATES = new Set(['california', 'new york']);
const BLOCKED_UA_MARKERS = [
    'crimea',
    'sebastopol',
    'sevastopol',
    'donetsk',
    'donetska',
    'luhansk',
    'lugansk',
    'luhanska',
];
export function emptyIndex() {
    return { v4: [], v6: [] };
}
export function isBlockedLocation(country, stateprov) {
    const code = country.trim().toUpperCase();
    const name = stateprov.trim().toLowerCase();
    if (EMBARGOED_COUNTRIES.has(code))
        return true;
    if (code === 'US' && BLOCKED_US_STATES.has(name))
        return true;
    if (code === 'UA' && BLOCKED_UA_MARKERS.some((marker) => name.includes(marker)))
        return true;
    return false;
}
export function parseIp(ip) {
    let value = ip.trim();
    const zone = value.indexOf('%');
    if (zone >= 0)
        value = value.slice(0, zone);
    if (value.startsWith('::ffff:')) {
        const mapped = parseV4(value.slice('::ffff:'.length));
        if (mapped !== null)
            return { version: 4, value: mapped };
    }
    if (value.includes('.')) {
        const v4 = parseV4(value);
        if (v4 !== null)
            return { version: 4, value: v4 };
    }
    const v6 = parseV6(value);
    if (v6 === null)
        return null;
    return { version: 6, value: v6 };
}
export function ipBlocked(ip, index) {
    const parsed = parseIp(ip);
    if (!parsed)
        return false;
    if (parsed.version === 4)
        return inNumRanges(parsed.value, index.v4);
    return inBigRanges(parsed.value, index.v6);
}
export function parseDatasetText(text) {
    const head = text.trimStart();
    if (head.startsWith('#') || head.startsWith('4 ') || head.startsWith('6 '))
        return parseCompact(text);
    return parseCityCsv(text);
}
export function indexToCompact(index) {
    const lines = [
        '# Blocked IP ranges',
        '# License: CC BY 4.0',
        '# Attribution: IP Geolocation by DB-IP https://db-ip.com',
    ];
    for (const [start, end] of index.v4) {
        lines.push(`4 ${start.toString(16).padStart(8, '0')} ${end.toString(16).padStart(8, '0')}`);
    }
    for (const [start, end] of index.v6) {
        lines.push(`6 ${start.toString(16).padStart(32, '0')} ${end.toString(16).padStart(32, '0')}`);
    }
    return `${lines.join('\n')}\n`;
}
function parseV4(ip) {
    const parts = ip.split('.');
    if (parts.length !== 4)
        return null;
    let value = 0;
    for (const part of parts) {
        if (!/^\d{1,3}$/.test(part))
            return null;
        const octet = Number(part);
        if (octet > 255)
            return null;
        value = value * 256 + octet;
    }
    return value;
}
function parseV6(ip) {
    let text = ip;
    if (text.includes('.')) {
        const last = text.lastIndexOf(':');
        const v4 = parseV4(text.slice(last + 1));
        if (v4 === null)
            return null;
        const hex = v4.toString(16).padStart(8, '0');
        text = `${text.slice(0, last + 1)}${hex.slice(0, 4)}:${hex.slice(4)}`;
    }
    const halves = text.split('::');
    if (halves.length > 2)
        return null;
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
    if (halves.length === 1 && left.length !== 8)
        return null;
    const missing = 8 - left.length - right.length;
    if (missing < 0)
        return null;
    const groups = [...left, ...Array(missing).fill('0'), ...right];
    if (groups.length !== 8)
        return null;
    let out = 0n;
    for (const group of groups) {
        if (!/^[0-9a-fA-F]{1,4}$/.test(group))
            return null;
        out = (out << 16n) + BigInt(parseInt(group, 16));
    }
    return out;
}
function inNumRanges(ip, ranges) {
    let lo = 0;
    let hi = ranges.length - 1;
    let found = -1;
    while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (ranges[mid][0] <= ip) {
            found = mid;
            lo = mid + 1;
        }
        else {
            hi = mid - 1;
        }
    }
    return found >= 0 && ip <= ranges[found][1];
}
function inBigRanges(ip, ranges) {
    let lo = 0;
    let hi = ranges.length - 1;
    let found = -1;
    while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (ranges[mid][0] <= ip) {
            found = mid;
            lo = mid + 1;
        }
        else {
            hi = mid - 1;
        }
    }
    return found >= 0 && ip <= ranges[found][1];
}
function parseCompact(text) {
    const v4 = [];
    const v6 = [];
    for (const line of text.split('\n')) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#'))
            continue;
        const [kind, startHex, endHex] = trimmed.split(/\s+/);
        if (!startHex || !endHex || !/^[0-9a-fA-F]+$/.test(startHex) || !/^[0-9a-fA-F]+$/.test(endHex)) {
            continue;
        }
        if (kind === '4') {
            const start = parseInt(startHex, 16);
            const end = parseInt(endHex, 16);
            if (start <= end)
                v4.push([start, end]);
        }
        else if (kind === '6') {
            const start = BigInt(`0x${startHex}`);
            const end = BigInt(`0x${endHex}`);
            if (start <= end)
                v6.push([start, end]);
        }
    }
    return { v4: mergeNum(v4), v6: mergeBig(v6) };
}
function parseCityCsv(text) {
    const v4 = [];
    const v6 = [];
    for (const row of parseCsv(text)) {
        if (row.length < 5 || row[0] === 'ip_start')
            continue;
        const parsedStart = parseIp(row[0]);
        const parsedEnd = parseIp(row[1]);
        if (!parsedStart || !parsedEnd || parsedStart.version !== parsedEnd.version)
            continue;
        if (!isBlockedLocation(row[3], row[4]))
            continue;
        // Same rule as scripts/build-blocked-ranges.py: subnational IPv6 is not reliable here.
        if (parsedStart.version === 6 && !EMBARGOED_COUNTRIES.has(row[3].trim().toUpperCase()))
            continue;
        if (parsedStart.version === 4 && parsedEnd.version === 4 && parsedStart.value <= parsedEnd.value) {
            v4.push([parsedStart.value, parsedEnd.value]);
        }
        if (parsedStart.version === 6 && parsedEnd.version === 6 && parsedStart.value <= parsedEnd.value) {
            v6.push([parsedStart.value, parsedEnd.value]);
        }
    }
    return { v4: mergeNum(v4), v6: mergeBig(v6) };
}
function mergeNum(ranges) {
    if (ranges.length === 0)
        return [];
    const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out = [[sorted[0][0], sorted[0][1]]];
    for (let i = 1; i < sorted.length; i++) {
        const last = out[out.length - 1];
        const [start, end] = sorted[i];
        if (start <= last[1] + 1)
            last[1] = Math.max(last[1], end);
        else
            out.push([start, end]);
    }
    return out;
}
function mergeBig(ranges) {
    if (ranges.length === 0)
        return [];
    const sorted = [...ranges].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
    const out = [[sorted[0][0], sorted[0][1]]];
    for (let i = 1; i < sorted.length; i++) {
        const last = out[out.length - 1];
        const [start, end] = sorted[i];
        if (start <= last[1] + 1n)
            last[1] = end > last[1] ? end : last[1];
        else
            out.push([start, end]);
    }
    return out;
}
function parseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i += 1;
                }
                else {
                    quoted = false;
                }
            }
            else {
                field += ch;
            }
            continue;
        }
        if (ch === '"')
            quoted = true;
        else if (ch === ',') {
            row.push(field);
            field = '';
        }
        else if (ch === '\n') {
            row.push(field);
            rows.push(row);
            row = [];
            field = '';
        }
        else if (ch !== '\r')
            field += ch;
    }
    if (field.length > 0 || row.length > 0) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}
