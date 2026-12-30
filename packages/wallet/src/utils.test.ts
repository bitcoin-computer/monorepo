import { describe, expect, it } from 'vitest'
import { getErrorMessage } from './utils'

describe('getErrorMessage', () => {
  it('says that the user may not change the object when their signature is not enough', () => {
    const missing = {
      name: 'MissingSignatureError',
      message: 'The transaction is not signed for ab:0.',
    }
    expect(getErrorMessage(missing)).toBe(
      'You are not authorised to make changes to this smart object',
    )
  })

  it('shows any other error as it is', () => {
    expect(getErrorMessage({ message: 'Insufficient balance' })).toBe('Insufficient balance')
  })
})
