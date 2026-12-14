import { expect } from 'chai'
import type { Computer } from '@bitcoin-computer/lib'
import { bagIsGenuine } from '../src/helper.js'

describe('bagIsGenuine when the module does not load', () => {
  it('returns false when computer.load throws and does not sync the root', async () => {
    let synced = false
    const computer = {
      async load() {
        throw new Error('module missing')
      },
      async sync() {
        synced = true
        return {}
      },
    } as unknown as Computer

    const genuine = await bagIsGenuine(computer, { _root: 'aa:0', mod: 'mod' }, 'mod')
    expect(genuine).to.eq(false)
    expect(synced).to.eq(false)
  })
})
