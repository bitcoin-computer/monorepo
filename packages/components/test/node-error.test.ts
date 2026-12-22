import { describe, expect, it } from 'vitest'
import { explainNodeError, userFacingError } from '../src/common/node-error'

describe('explainNodeError', () => {
  it('names the node and how to start it when nothing answers', () => {
    const error = Object.assign(new Error('Network Error'), {
      code: 'ERR_NETWORK',
      config: { url: 'http://127.0.0.1:1031/v1/LTC/regtest/rpc' },
    })
    expect(explainNodeError(error)).toBe(
      "Can't reach the node at http://127.0.0.1:1031. Start it and leave it running. See packages/node/README.md.",
    )
  })

  it('keeps an HTTP error from the node', () => {
    const error = Object.assign(new Error('Request failed with status code 500'), {
      response: { status: 500, data: { error: 'rpc failed' } },
    })
    expect(explainNodeError(error)).toBeUndefined()
    expect(userFacingError(error, 'fallback')).toBe('Request failed with status code 500')
  })

  it('uses a fallback URL for a fetch failure', () => {
    expect(explainNodeError(new TypeError('Failed to fetch'), 'http://localhost:1031')).toBe(
      "Can't reach the node at http://localhost:1031. Start it and leave it running. See packages/node/README.md.",
    )
  })
})
