import { useEffect, useState } from 'react'
import { useSandboxChannel } from './channel'
import { liveUserContentOrigin } from './sandbox'
import { UserContentFrame } from './UserContentFrame'

/** Runs a module render() inside the shared user-content frame. */
export function RenderEmbed({
  renderSource,
  state,
}: {
  renderSource: string
  state: Record<string, unknown>
}) {
  const origin = liveUserContentOrigin()
  const { frameRef, ask } = useSandboxChannel(origin)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!origin) return
    let cancelled = false
    setError(null)
    ask('render', { renderSource, state })
      .then((data) => {
        if (cancelled || !data || typeof data !== 'object') return
        const rec = data as Record<string, unknown>
        if (rec.ok !== true && typeof rec.error === 'string') setError(rec.error)
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'The app frame failed.')
      })
    return () => {
      cancelled = true
    }
  }, [ask, origin, renderSource, state])

  if (!origin) {
    return (
      <p className="text-sm text-gray-600 dark:text-gray-400">
        Set USER_CONTENT_ORIGIN to show this app.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {error ? <p className="text-sm text-red-600 dark:text-red-400">{error}</p> : null}
      <UserContentFrame origin={origin} title="App" frameRef={frameRef} />
    </div>
  )
}
