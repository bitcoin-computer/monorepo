import { envFlag } from './flags'
import { emptyIndex, indexToCompact, parseDatasetText, type BlockIndex } from './geo'
import { createMiddleware } from './middleware'

export { envFlag }

type NodeIo = {
  readFileSync: (path: string) => Uint8Array
  gunzipSync: (buf: Uint8Array) => Uint8Array
  gzipSync: (buf: Uint8Array) => Uint8Array
}

type MiddlewareServer = { middlewares: { use: (fn: ReturnType<typeof createMiddleware>) => void } }

async function nodeIo(): Promise<NodeIo> {
  const load = new Function('specifier', 'return import(specifier)') as (
    specifier: string,
  ) => Promise<Record<string, unknown>>
  const fs = await load('node:fs')
  const zlib = await load('node:zlib')
  const readFileSync = fs.readFileSync
  const gunzipSync = zlib.gunzipSync
  const gzipSync = zlib.gzipSync
  if (
    typeof readFileSync !== 'function' ||
    typeof gunzipSync !== 'function' ||
    typeof gzipSync !== 'function'
  ) {
    throw new Error('node io missing')
  }
  return {
    readFileSync: readFileSync as NodeIo['readFileSync'],
    gunzipSync: gunzipSync as NodeIo['gunzipSync'],
    gzipSync: gzipSync as NodeIo['gzipSync'],
  }
}

function isGzip(bytes: Uint8Array): boolean {
  return bytes.length > 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
}

export async function createCompliancePlugin(options: { geoblock: boolean; datasetPath: string }) {
  let index: BlockIndex = emptyIndex()
  let gz: Uint8Array | null = null
  if (options.geoblock) {
    try {
      const io = await nodeIo()
      const bytes = io.readFileSync(options.datasetPath)
      const text = new TextDecoder().decode(isGzip(bytes) ? io.gunzipSync(bytes) : bytes)
      index = parseDatasetText(text)
      gz = isGzip(bytes) ? bytes : io.gzipSync(new TextEncoder().encode(indexToCompact(index)))
    } catch (err) {
      console.warn(
        `Geoblock is on but the dataset at ${options.datasetPath} could not be read. Unresolved locations are allowed.`,
      )
      console.warn(err)
    }
  }
  const middleware = createMiddleware({ geoblock: options.geoblock, index, datasetGz: gz })
  return {
    name: 'compliance',
    configureServer(server: MiddlewareServer) {
      server.middlewares.use(middleware)
    },
    configurePreviewServer(server: MiddlewareServer) {
      server.middlewares.use(middleware)
    },
    generateBundle(this: {
      emitFile: (file: { type: 'asset'; fileName: string; source: Uint8Array }) => void
    }) {
      if (!gz || gz.length === 0) return
      this.emitFile({ type: 'asset', fileName: 'geo-blocked.txt.gz', source: gz })
    },
  }
}
