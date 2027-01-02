import {
  activityTime,
  avatarColor,
  buildThread,
  channelInitials,
  compareChats,
  formatClock,
  formatDayLabel,
  formatListTime,
  messageInitials,
  parseChatMessage,
  participantLabel,
  previewText,
  readMessages,
} from './chat-display'

const now = new Date(2027, 0, 1, 15, 30).getTime()

function at(year: number, month: number, day: number, hour = 12, minute = 0) {
  return new Date(year, month - 1, day, hour, minute).getTime()
}

describe('chat display', () => {
  it('parses posted messages and keeps unreadable entries visible', () => {
    expect(parseChatMessage('{"text":"hi","publicKey":"abc","time":"1"}')).toEqual({
      text: 'hi',
      publicKey: 'abc',
      time: '1',
    })
    expect(parseChatMessage('not json')).toBeNull()
    expect(parseChatMessage('{"text":1,"publicKey":"abc"}')).toBeNull()
    expect(readMessages(['not json'])).toEqual([{ text: 'not json', publicKey: '', time: '' }])
  })

  it('formats list times the way a messenger does', () => {
    expect(formatClock(String(at(2027, 1, 1, 9, 5)))).toBe('09:05')
    expect(formatListTime(String(at(2027, 1, 1, 9, 5)), now)).toBe('09:05')
    expect(formatListTime(String(at(2026, 12, 31, 18, 0)), now)).toBe('Yesterday')
    expect(formatDayLabel(String(at(2027, 1, 1, 9, 5)), now)).toBe('Today')
    expect(formatDayLabel(String(at(2026, 12, 31, 18, 0)), now)).toBe('Yesterday')

    const withinWeek = at(2026, 12, 28, 8, 0)
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    expect(formatListTime(String(withinWeek), now)).toBe(weekdays[new Date(withinWeek).getDay()])
    expect(formatListTime(String(at(2026, 12, 20, 8, 0)), now)).toBe('Dec 20, 2026')
    expect(formatListTime(String(at(2027, 1, 1, 9, 0) - 8 * 86_400_000), now)).toMatch(/^Dec /)
  })

  it('builds initials, a stable avatar color, and a participant count', () => {
    expect(channelInitials('General Chat')).toBe('GC')
    expect(channelInitials('design')).toBe('DE')
    expect(channelInitials('  ')).toBe('#')
    expect(messageInitials('02abcdef')).toBe('EF')
    expect(messageInitials('')).toBe('?')
    expect(avatarColor('abc')).toBe(avatarColor('abc'))
    expect(avatarColor('abc')).toMatch(/^var\(--bc-/)
    expect(participantLabel(1)).toBe('1 participant')
    expect(participantLabel(3)).toBe('3 participants')
  })

  it('previews the latest message and sorts recent chats first', () => {
    const older = `{"text":"earlier","publicKey":"me","time":"${at(2027, 1, 1, 9, 0)}"}`
    const newer = `{"text":"  hello   there  ","publicKey":"me","time":"${at(2027, 1, 1, 11, 0)}"}`
    expect(previewText([older, newer], 'me')).toBe('You: hello there')
    expect(previewText([])).toBe('No messages yet')
    expect(activityTime([newer])).toBe(at(2027, 1, 1, 11, 0))

    const chats = [
      { channelName: 'B', messages: [older] },
      { channelName: 'A', messages: [newer] },
      { channelName: 'C', messages: [] as string[] },
    ]
    expect([...chats].sort(compareChats).map((chat) => chat.channelName)).toEqual(['A', 'B', 'C'])
  })

  it('groups a run of messages and splits days', () => {
    const self = 'me'
    const other = 'them'
    const items = buildThread(
      [
        { text: 'a', publicKey: other, time: String(at(2026, 12, 31, 10, 0)) },
        { text: 'b', publicKey: other, time: String(at(2027, 1, 1, 10, 0)) },
        { text: 'c', publicKey: other, time: String(at(2027, 1, 1, 10, 1)) },
        { text: 'd', publicKey: self, time: String(at(2027, 1, 1, 10, 2)) },
      ],
      self,
      now,
    )

    expect(items.map((item) => item.kind)).toEqual(['day', 'message', 'day', 'message', 'message', 'message'])
    expect(items[0]).toMatchObject({ kind: 'day', label: 'Yesterday' })
    expect(items[2]).toMatchObject({ kind: 'day', label: 'Today' })
    expect(items[3]).toMatchObject({ grouped: false, showAvatar: false, tail: false })
    expect(items[4]).toMatchObject({ grouped: true, showAvatar: true, tail: true })
    expect(items[5]).toMatchObject({ mine: true, showAvatar: false, tail: true, grouped: false })
  })
})
