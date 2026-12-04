#!/usr/bin/env node
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { refresh } from './list.js';
function xmlArg() {
    const index = process.argv.indexOf('--xml');
    if (index === -1)
        return undefined;
    const file = process.argv[index + 1];
    if (!file || file.startsWith('--'))
        throw new Error('OFAC SDN: --xml needs a file path');
    return path.resolve(file);
}
async function main() {
    try {
        const list = await refresh({ xmlPath: xmlArg() });
        const counts = Object.entries(list.chains)
            .map(([asset, addresses]) => `${asset}:${addresses.length}`)
            .join(' ');
        console.log(`OFAC SDN refreshed ${list.refreshedAt} publishDate=${list.publishDate ?? 'unknown'} sha256=${list.sha256} ${counts}`);
    }
    catch (error) {
        console.error(error instanceof Error ? error.message : error);
        process.exitCode = 1;
    }
}
const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : '';
if (import.meta.url === entry)
    void main();
//# sourceMappingURL=refresh.js.map