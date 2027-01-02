export type ChatMessage = {
  text: string
  publicKey: string
  time: string
}

export type ThreadItem =
  | { kind: 'day'; key: string; label: string }
  | {
      kind: 'message'
      key: string
      message: ChatMessage
      mine: boolean
      grouped: boolean
      showAvatar: boolean
      tail: boolean
    }

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Dark brand steps so white initials stay readable. Channel avatars use --primary instead.
const AVATAR_COLORS = [
  'var(--bc-blue-700)',
  'var(--bc-blue-900)',
  'var(--bc-success-900)',
  'var(--bc-warning-900)',
  'var(--bc-danger-900)',
  'var(--bc-blue-500)',
] as const

const DAY_MS = 86_400_000

function parseTime(time: string): Date | null {
  const ms = Number(time)
  if (!Number.isFinite(ms)) return null
  const date = new Date(ms)
  if (Number.isNaN(date.getTime())) return null
  return date
}

function startOfDay(ms: number): number {
  const date = new Date(ms)
  date.setHours(0, 0, 0, 0)
  return date.getTime()
}

function dayDistance(time: string, now: number): number | null {
  const date = parseTime(time)
  if (!date) return null
  return Math.round((startOfDay(now) - startOfDay(date.getTime())) / DAY_MS)
}

export function parseChatMessage(raw: string): ChatMessage | null {
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object') return null
    const record = value as Record<string, unknown>
    if (typeof record.text !== 'string' || typeof record.publicKey !== 'string') return null
    return {
      text: record.text,
      publicKey: record.publicKey,
      time: typeof record.time === 'string' ? record.time : '',
    }
  } catch {
    return null
  }
}

export function readMessages(raw: string[] | undefined): ChatMessage[] {
  if (!raw) return []
  return raw.map((entry) => {
    const parsed = parseChatMessage(entry)
    if (parsed) return parsed
    return { text: entry, publicKey: '', time: '' }
  })
}

export function lastMessage(raw: string[] | undefined): ChatMessage | null {
  if (!raw || raw.length === 0) return null
  const entry = raw[raw.length - 1]
  return parseChatMessage(entry) ?? { text: entry, publicKey: '', time: '' }
}

export function activityTime(raw: string[] | undefined): number {
  const last = lastMessage(raw)
  if (!last) return 0
  const ms = Number(last.time)
  return Number.isFinite(ms) ? ms : 0
}

export function compareChats(
  a: { messages?: string[]; channelName?: string },
  b: { messages?: string[]; channelName?: string },
): number {
  const byTime = activityTime(b.messages) - activityTime(a.messages)
  if (byTime !== 0) return byTime
  return (a.channelName ?? '').localeCompare(b.channelName ?? '')
}

export function previewText(raw: string[] | undefined, selfKey?: string): string {
  const last = lastMessage(raw)
  if (!last) return 'No messages yet'
  const text = last.text.replace(/\s+/g, ' ').trim()
  const body = text || 'Empty message'
  if (selfKey && last.publicKey === selfKey) return `You: ${body}`
  return body
}

export function channelInitials(name: string | undefined): string {
  const trimmed = name?.trim() ?? ''
  if (!trimmed) return '#'
  const parts = trimmed.split(/\s+/).filter(Boolean)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase()
}

export function messageInitials(publicKey: string): string {
  const cleaned = publicKey.replace(/[^0-9a-z]/gi, '')
  if (cleaned.length < 2) return '?'
  return cleaned.slice(-2).toUpperCase()
}

export function avatarColor(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[hash % AVATAR_COLORS.length]
}

export function formatClock(time: string): string {
  const date = parseTime(time)
  if (!date) return ''
  const hours = date.getHours().toString().padStart(2, '0')
  const minutes = date.getMinutes().toString().padStart(2, '0')
  return `${hours}:${minutes}`
}

export function formatListTime(time: string, now = Date.now()): string {
  const date = parseTime(time)
  const distance = dayDistance(time, now)
  if (!date || distance === null) return ''
  if (distance <= 0) return formatClock(time)
  if (distance === 1) return 'Yesterday'
  if (distance < 7) return WEEKDAYS[date.getDay()]
  const base = `${MONTHS[date.getMonth()]} ${date.getDate()}`
  if (date.getFullYear() === new Date(now).getFullYear()) return base
  return `${base}, ${date.getFullYear()}`
}

export function formatDayLabel(time: string, now = Date.now()): string {
  const date = parseTime(time)
  const distance = dayDistance(time, now)
  if (!date || distance === null) return ''
  if (distance <= 0) return 'Today'
  if (distance === 1) return 'Yesterday'
  const base = `${MONTHS[date.getMonth()]} ${date.getDate()}`
  if (date.getFullYear() === new Date(now).getFullYear()) return base
  return `${base}, ${date.getFullYear()}`
}

export function timeDateTime(time: string): string | undefined {
  const date = parseTime(time)
  if (!date) return undefined
  return date.toISOString()
}

export function participantLabel(count: number): string {
  if (count === 1) return '1 participant'
  return `${count} participants`
}

function sameGroup(a: ChatMessage | undefined, b: ChatMessage | undefined, now: number): boolean {
  if (!a || !b) return false
  if (!a.publicKey || a.publicKey !== b.publicKey) return false
  return formatDayLabel(a.time, now) === formatDayLabel(b.time, now)
}

export function buildThread(messages: ChatMessage[], selfKey: string, now = Date.now()): ThreadItem[] {
  const items: ThreadItem[] = []
  let lastDay = ''

  messages.forEach((message, index) => {
    const day = formatDayLabel(message.time, now)
    if (day && day !== lastDay) {
      items.push({ kind: 'day', key: `day-${day}-${index}`, label: day })
      lastDay = day
    }

    const prev = messages[index - 1]
    const next = messages[index + 1]
    const mine = message.publicKey !== '' && message.publicKey === selfKey
    const grouped = sameGroup(prev, message, now)
    const continues = sameGroup(message, next, now)

    items.push({
      kind: 'message',
      key: `${message.publicKey}-${message.time}-${index}`,
      message,
      mine,
      grouped,
      showAvatar: !mine && !continues,
      tail: !continues,
    })
  })

  return items
}
