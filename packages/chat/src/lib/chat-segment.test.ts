import { publishSegment } from './chat-segment'

describe('publishSegment', () => {
  it('creates the next segment with computer.new and does not broadcast from the app', async () => {
    const calls: string[] = []
    const computer = {
      new: async () => {
        calls.push('new')
        return { _id: 'next' }
      },
      encode: async () => {
        calls.push('encode')
        return { tx: { id: 'tx' }, effect: { res: { _id: 'encoded' } } }
      },
      broadcast: async () => {
        calls.push('broadcast')
      },
    }

    const created = await publishSegment(computer as never, 'mod:0', 'prev-rev', {
      channelName: 'Room',
      messages: ['hi'],
      owners: ['02alice'],
    })

    expect(created._id).toBe('next')
    expect(calls).toEqual(['new'])
  })
})
