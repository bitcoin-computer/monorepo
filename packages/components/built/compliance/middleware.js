import { ACCESS_PATH, DATASET_PATH } from './decide';
import { ipBlocked } from './geo';
import { blockPageHtml } from './html';
export function requestIp(req) {
    const cf = header(req, 'cf-connecting-ip');
    if (cf)
        return normalizeIp(cf);
    const forwarded = header(req, 'x-forwarded-for');
    if (forwarded)
        return normalizeIp(forwarded.split(',')[0] ?? '');
    return normalizeIp(req.socket?.remoteAddress ?? '');
}
export function createMiddleware(options) {
    const page = blockPageHtml();
    return (req, res, next) => {
        const path = (req.url ?? '/').split('?')[0] || '/';
        if (path === ACCESS_PATH) {
            const blocked = options.geoblock && ipBlocked(requestIp(req), options.index);
            res.statusCode = 200;
            res.setHeader('content-type', 'application/json; charset=utf-8');
            res.setHeader('cache-control', 'no-store');
            res.end(JSON.stringify({ blocked }));
            return;
        }
        if (path === DATASET_PATH && options.datasetGz && options.datasetGz.length > 0) {
            res.statusCode = 200;
            res.setHeader('content-type', 'application/gzip');
            res.setHeader('cache-control', 'public, max-age=86400');
            res.end(options.datasetGz);
            return;
        }
        if (options.geoblock && isDocument(req, path) && ipBlocked(requestIp(req), options.index)) {
            res.statusCode = 403;
            res.setHeader('content-type', 'text/html; charset=utf-8');
            res.setHeader('cache-control', 'no-store');
            res.end(page);
            return;
        }
        next();
    };
}
function isDocument(req, path) {
    const dest = header(req, 'sec-fetch-dest');
    if (dest === 'document')
        return true;
    if (dest)
        return false;
    if (path === '/' || path.endsWith('.html'))
        return true;
    const leaf = path.slice(path.lastIndexOf('/') + 1);
    return leaf.length > 0 && !leaf.includes('.');
}
function header(req, name) {
    const value = req.headers[name] ?? req.headers[name.toLowerCase()];
    if (Array.isArray(value))
        return value[0] ?? '';
    return value ?? '';
}
function normalizeIp(ip) {
    const value = ip.trim();
    return value.startsWith('::ffff:') ? value.slice('::ffff:'.length) : value;
}
