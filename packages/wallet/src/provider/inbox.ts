/**
 * Holds parent requests that arrive before the drawer is unlocked.
 * The password screen has no controller yet. Unlock drains the queue.
 */
export type ParentInbox = {
  push(event: MessageEvent): void
  bind(handler: ((event: MessageEvent) => void) | null): void
}

export function createParentInbox(): ParentInbox {
  const queued: MessageEvent[] = []
  let handler: ((event: MessageEvent) => void) | null = null
  return {
    push(event) {
      if (handler) handler(event)
      else queued.push(event)
    },
    bind(next) {
      handler = next
      if (!next) return
      const waiting = queued.splice(0)
      for (const event of waiting) next(event)
    },
  }
}
