import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as chai from 'chai';
import { SOURCE_URL, assertNotListed, isListed, refresh } from '../src/index.js';
import { assertNotListed as browserAssertNotListed, isListed as browserIsListed, loadList, } from '../src/browser.js';
const { expect } = chai;
const fixture = fileURLToPath(new URL('../../test/fixture.xml', import.meta.url));
const savedPath = process.env.SDN_LIST_PATH;
const savedAge = process.env.SDN_MAX_AGE_MS;
const savedFetch = globalThis.fetch;
function listFile() {
    return JSON.parse(readFileSync(process.env.SDN_LIST_PATH, 'utf8'));
}
describe('sdn-screen', () => {
    let dir = '';
    beforeEach(() => {
        dir = mkdtempSync(path.join(tmpdir(), 'sdn-test-'));
        process.env.SDN_LIST_PATH = path.join(dir, 'sdn-list.json');
        delete process.env.SDN_MAX_AGE_MS;
        globalThis.fetch = (() => {
            throw new Error('treasury fetch is not allowed in tests');
        });
    });
    afterEach(() => {
        if (savedPath === undefined)
            delete process.env.SDN_LIST_PATH;
        else
            process.env.SDN_LIST_PATH = savedPath;
        if (savedAge === undefined)
            delete process.env.SDN_MAX_AGE_MS;
        else
            process.env.SDN_MAX_AGE_MS = savedAge;
        globalThis.fetch = savedFetch;
        rmSync(dir, { recursive: true, force: true });
    });
    it('detects an LTC fixture address and an ETH address, and ignores a random one', async () => {
        const list = await refresh({ xmlPath: fixture, assets: ['LTC', 'ETH', 'XBT'] });
        const sha256 = createHash('sha256').update(readFileSync(fixture)).digest('hex');
        expect(list.ok).to.equal(true);
        expect(list.sourceUrl).to.equal(SOURCE_URL);
        expect(list.publishDate).to.equal('2026-01-02');
        expect(list.sha256).to.equal(sha256);
        expect(Date.now() - Date.parse(list.refreshedAt)).to.be.lessThan(60_000);
        expect(listFile().sha256).to.equal(sha256);
        expect(isListed('LtcListedFixtureAddress', 'LTC')).to.equal(true);
        expect(isListed('ltclistedfixtureaddress', 'LTC')).to.equal(false);
        expect(isListed('0xETHLISTEDFIXTUREADDRESS', 'ETH')).to.equal(true);
        expect(isListed('XbtListedFixtureAddress', 'BTC')).to.equal(true);
        expect(isListed('LtcRandomUnusedAddress', 'LTC')).to.equal(false);
    });
    it('refuses when the list is missing, stale, or the refresh failed', async () => {
        expect(() => isListed('LtcListedFixtureAddress', 'LTC')).to.throw(/sanctions list is missing/);
        await refresh({ xmlPath: fixture, assets: ['LTC', 'ETH', 'XBT'] });
        const fresh = listFile();
        fresh.refreshedAt = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString();
        writeFileSync(process.env.SDN_LIST_PATH, JSON.stringify(fresh));
        expect(() => assertNotListed('LtcRandomUnusedAddress', 'LTC')).to.throw(/sanctions list is stale/);
        process.env.SDN_MAX_AGE_MS = '1000';
        fresh.refreshedAt = new Date(Date.now() - 2000).toISOString();
        writeFileSync(process.env.SDN_LIST_PATH, JSON.stringify(fresh));
        expect(() => isListed('LtcRandomUnusedAddress', 'LTC')).to.throw(/stale/);
        writeFileSync(path.join(dir, 'bad.xml'), '<not-xml');
        try {
            await refresh({ xmlPath: path.join(dir, 'bad.xml'), assets: ['LTC'] });
            expect.fail('refresh should fail');
        }
        catch (error) {
            expect(error.message).to.match(/parser failed/);
        }
        expect(listFile().ok).to.equal(false);
        expect(() => isListed('LtcListedFixtureAddress', 'LTC')).to.throw(/refresh failed/);
    });
});
describe('browser list', () => {
    const savedFetch = globalThis.fetch;
    afterEach(() => {
        globalThis.fetch = savedFetch;
    });
    function serve(body, ok = true) {
        globalThis.fetch = (async () => ({
            ok,
            json: async () => body,
        }));
    }
    it('detects a listed address from a fetched list and refuses a stale one', async () => {
        const list = {
            sourceUrl: SOURCE_URL,
            publishDate: '2026-01-02',
            sha256: 'abc',
            refreshedAt: new Date().toISOString(),
            maxAgeMs: 48 * 60 * 60 * 1000,
            ok: true,
            chains: { LTC: ['LtcListedFixtureAddress'], ETH: ['0xethlistedfixtureaddress'] },
        };
        serve(list);
        await loadList('/sdn-list.json');
        expect(browserIsListed('LtcListedFixtureAddress', 'LTC')).to.equal(true);
        expect(browserIsListed('0xEthListedFixtureAddress', 'eth')).to.equal(true);
        expect(browserIsListed('LtcRandomUnusedAddress', 'LTC')).to.equal(false);
        serve({ ...list, refreshedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString() });
        try {
            await loadList('/sdn-list.json');
            expect.fail('stale list should not load');
        }
        catch (error) {
            expect(error.message).to.match(/stale/);
        }
        expect(() => browserAssertNotListed('LtcRandomUnusedAddress', 'LTC')).to.throw(/missing/);
    });
});
//# sourceMappingURL=screen.test.js.map