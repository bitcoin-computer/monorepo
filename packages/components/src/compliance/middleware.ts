import { ACCESS_PATH, DATASET_PATH } from './decide'
import { ipBlocked, type BlockIndex } from './geo'
import { blockPageHtml } from './html'

export type ComplianceRequest = {
  url?: string
  headers: Record<string, string | string[] | undefined>
  socket?: { remoteAddress?: string | null }
}

export type ComplianceResponse = {
  statusCode: number
  setHeader: (name: string, value: string) => void
  end: (body?: string | Uint8Array) => void
}

export function requestIp(req: ComplianceRequest): string {
  const cf = header(req, 'cf-connecting-ip')
  if (cf) return normalizeIp(cf)
  const forwarded = header(req, 'x-forwarded-for')
  if (forwarded) return normalizeIp(forwarded.split(',')[0] ?? '')
  return normalizeIp(req.socket?.remoteAddress ?? '')
}

export function createMiddleware(options: {
  geoblock: boolean
  index: BlockIndex
  datasetGz?: Uint8Array | null
}): (req: ComplianceRequest, res: ComplianceResponse, next: () => void) => void {
  const page = blockPageHtml()
  return (req, res, next) => {
    const path = (req.url ?? '/').split('?')[0] || '/'
    if (path === ACCESS_PATH) {
      const blocked = options.geoblock && ipBlocked(requestIp(req), options.index)
      res.statusCode = 200
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(JSON.stringify({ blocked }))
      return
    }
    if (path === DATASET_PATH && options.datasetGz && options.datasetGz.length > 0) {
      res.statusCode = 200
      res.setHeader('content-type', 'application/gzip')
      res.setHeader('cache-control', 'public, max-age=86400')
      res.end(options.datasetGz)
      return
    }
    if (options.geoblock && isDocument(req, path) && ipBlocked(requestIp(req), options.index)) {
      res.statusCode = 403
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(page)
      return
    }
    next()
  }
}

function isDocument(req: ComplianceRequest, path: string): boolean {
  const dest = header(req, 'sec-fetch-dest')
  if (dest === 'document') return true
  if (dest) return false
  if (path === '/' || path.endsWith('.html')) return true
  const leaf = path.slice(path.lastIndexOf('/') + 1)
  return leaf.length > 0 && !leaf.includes('.')
}

function header(req: ComplianceRequest, name: string): string {
  const value = req.headers[name] ?? req.headers[name.toLowerCase()]
  if (Array.isArray(value)) return value[0] ?? ''
  return value ?? ''
}

function normalizeIp(ip: string): string {
  const value = ip.trim()
  return value.startsWith('::ffff:') ? value.slice('::ffff:'.length) : value
}
