import { envFlag } from './flags';
import { emptyIndex, indexToCompact, parseDatasetText } from './geo';
import { createMiddleware } from './middleware';
export { envFlag };
async function nodeIo() {
    const load = new Function('specifier', 'return import(specifier)');
    const fs = await load('node:fs');
    const zlib = await load('node:zlib');
    const readFileSync = fs.readFileSync;
    const gunzipSync = zlib.gunzipSync;
    const gzipSync = zlib.gzipSync;
    if (typeof readFileSync !== 'function' ||
        typeof gunzipSync !== 'function' ||
        typeof gzipSync !== 'function') {
        throw new Error('node io missing');
    }
    return {
        readFileSync: readFileSync,
        gunzipSync: gunzipSync,
        gzipSync: gzipSync,
    };
}
function isGzip(bytes) {
    return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}
export async function createCompliancePlugin(options) {
    let index = emptyIndex();
    let gz = null;
    if (options.geoblock) {
        try {
            const io = await nodeIo();
            const bytes = io.readFileSync(options.datasetPath);
            const text = new TextDecoder().decode(isGzip(bytes) ? io.gunzipSync(bytes) : bytes);
            index = parseDatasetText(text);
            gz = isGzip(bytes) ? bytes : io.gzipSync(new TextEncoder().encode(indexToCompact(index)));
        }
        catch (err) {
            console.warn(`Geoblock is on but the dataset at ${options.datasetPath} could not be read. Unresolved locations are allowed.`);
            console.warn(err);
        }
    }
    const middleware = createMiddleware({ geoblock: options.geoblock, index, datasetGz: gz });
    return {
        name: 'compliance',
        configureServer(server) {
            server.middlewares.use(middleware);
        },
        configurePreviewServer(server) {
            server.middlewares.use(middleware);
        },
        generateBundle() {
            if (!gz || gz.length === 0)
                return;
            this.emitFile({ type: 'asset', fileName: 'geo-blocked.txt.gz', source: gz });
        },
    };
}
