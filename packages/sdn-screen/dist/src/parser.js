import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { OFAC_ASSETS, normalizeAddress } from './check.js';
const PARSER = fileURLToPath(new URL('../../vendor/ofac-sanctioned-digital-currency-addresses/generate-address-list.py', import.meta.url));
export function publishDateFromXml(xml) {
    const block = xml.match(/<DateOfIssue\b[^>]*>([\s\S]*?)<\/DateOfIssue>/);
    if (!block)
        return null;
    const year = block[1].match(/<Year>(\d{4})<\/Year>/);
    const month = block[1].match(/<Month>(\d{1,2})<\/Month>/);
    const day = block[1].match(/<Day>(\d{1,2})<\/Day>/);
    if (!year || !month || !day)
        return null;
    return `${year[1]}-${month[1].padStart(2, '0')}-${day[1].padStart(2, '0')}`;
}
function missingAsset(message) {
    const match = message.match(/Digital Currency Address - ([A-Z0-9]+)/);
    return match ? match[1] : null;
}
function runOnce(xmlPath, assets) {
    const outDir = mkdtempSync(path.join(tmpdir(), 'sdn-parse-'));
    try {
        const result = spawnSync('python3', [PARSER, '-sdn', xmlPath, '-f', 'JSON', '-path', outDir, ...assets], { encoding: 'utf8' });
        if (result.error) {
            throw new Error(`OFAC SDN: parser failed to start: ${result.error.message}`);
        }
        if (result.status !== 0) {
            const detail = (result.stderr || result.stdout || `exit ${result.status}`).trim().slice(0, 400);
            throw new Error(`OFAC SDN: parser failed: ${detail}`);
        }
        const chains = {};
        for (const asset of assets) {
            const parsed = JSON.parse(readFileSync(path.join(outDir, `sanctioned_addresses_${asset}.json`), 'utf8'));
            if (!Array.isArray(parsed) || parsed.some((item) => typeof item !== 'string')) {
                throw new Error(`OFAC SDN: parser output for ${asset} is not a list of addresses`);
            }
            chains[asset] = [...new Set(parsed.map((address) => normalizeAddress(address, asset)))];
        }
        return chains;
    }
    finally {
        rmSync(outDir, { recursive: true, force: true });
    }
}
/**
 * Runs the vendored parser. LTC must be present. A ticker the file does not
 * define is stored as an empty set so one unused asset does not block refresh.
 */
export function parseSanctionedAddresses(xmlPath, assets = OFAC_ASSETS) {
    const pending = [...assets];
    const chains = {};
    while (pending.length > 0) {
        try {
            Object.assign(chains, runOnce(xmlPath, pending));
            return chains;
        }
        catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            const asset = missingAsset(message);
            if (!asset || !pending.includes(asset))
                throw error;
            if (asset === 'LTC') {
                throw new Error('OFAC SDN: parser failed: Digital Currency Address - LTC is missing');
            }
            chains[asset] = [];
            pending.splice(pending.indexOf(asset), 1);
        }
    }
    return chains;
}
//# sourceMappingURL=parser.js.map