import * as dotenv from 'dotenv'
import { Computer } from '@bitcoin-computer/lib'

dotenv.config()

export async function fund(chain, addresses: string[] = []) {
  const network = (process.env.NETWORK as any) || 'regtest'
  const port = process.env.PORT || '1031'
  const url = process.env.BCN_URL || `http://localhost:${port}`
  const computer = new Computer({ chain, network, url })

  try {
    // Send to address
    await Promise.all(addresses.map((address) => computer.rpc('generateToAddress', `1 ${address}`)))

    // Mine 100 blocks on top
    await computer.rpc('generateToAddress', '100 mrpdUjdfFZQWRYaqgqjgoXTJqn5rwahTHr')
  } catch (error) {
    throw new Error(fundError(error, url))
  }
}

function fundError(error: unknown, url: string): string {
  const err = error as { code?: string; message?: string; response?: unknown; cause?: { code?: string } }
  const code = err?.code || err?.cause?.code
  const refused =
    !err?.response &&
    (code === 'ECONNREFUSED' ||
      code === 'ENOTFOUND' ||
      code === 'ERR_NETWORK' ||
      err?.message === 'Network Error' ||
      (typeof err?.message === 'string' && /ECONNREFUSED|ENOTFOUND/.test(err.message)))
  if (refused) {
    return `Can't reach the node at ${url}. Start it and leave it running. See packages/node/README.md.`
  }
  return error instanceof Error && error.message ? error.message : 'The fund request failed.'
}

const [, , chain, ...addressList] = process.argv

fund(chain.toUpperCase(), addressList)
  .then(() => {
    console.log(`Funded ${addressList.join(', ')}.`)
    process.exit(0)
  })
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error))
    process.exit(1)
  })
