/** Shared sandbox policy for playground and render() embeds. */

export const USER_CONTENT_SANDBOX = 'allow-scripts'
export const USER_CONTENT_MESSAGE = 'bc-user-content'
export const SANDBOX_PATH = '/sandbox.html'

const CLASS_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/
const MAX_CLASS_SOURCE = 200_000

export type ClassInspect =
  | { ok: true; classSource: string; name: string }
  | { ok: false; error: string }

type PublicConfig = { USER_CONTENT_ORIGIN?: string }

/** Origin only. The hostname comes from config, never from a built-in default. */
export function readUserContentOrigin(
  env: Record<string, string | undefined>,
): string | undefined {
  const raw = env.USER_CONTENT_ORIGIN?.trim()
  if (!raw || raw === 'undefined' || raw === 'null') return undefined
  try {
    const url = new URL(raw)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    return url.origin
  } catch {
    return undefined
  }
}

/** Runtime config wins, then the process env, then the Vite build value. */
export function liveUserContentOrigin(): string | undefined {
  const env: Record<string, string | undefined> = {}
  if (typeof window !== 'undefined') {
    const host = window as Window & {
      __BC_APP_CONFIG__?: PublicConfig
      __BC_PUBLIC_CONFIG__?: PublicConfig
      __BC_CONFIG__?: PublicConfig
    }
    env.USER_CONTENT_ORIGIN =
      host.__BC_APP_CONFIG__?.USER_CONTENT_ORIGIN ??
      host.__BC_PUBLIC_CONFIG__?.USER_CONTENT_ORIGIN ??
      host.__BC_CONFIG__?.USER_CONTENT_ORIGIN
  }
  if (!env.USER_CONTENT_ORIGIN && typeof process !== 'undefined') {
    env.USER_CONTENT_ORIGIN = process.env.USER_CONTENT_ORIGIN
  }
  if (!env.USER_CONTENT_ORIGIN && import.meta.env) {
    const vite = import.meta.env.VITE_USER_CONTENT_ORIGIN
    if (typeof vite === 'string') env.USER_CONTENT_ORIGIN = vite
  }
  return readUserContentOrigin(env)
}

export function sandboxSrc(origin: string): string {
  return `${origin}${SANDBOX_PATH}`
}

/**
 * A frame without allow-same-origin has an opaque origin. The browser reports
 * that origin as the string "null". A message from any other origin is refused,
 * including the user-content host itself (that would mean the sandbox was off).
 */
export function isOpaqueSandboxEvent(event: { source: unknown; origin: string }, frame: unknown): boolean {
  return frame != null && event.source === frame && event.origin === 'null'
}

export function plainClassResult(data: unknown): ClassInspect {
  if (!data || typeof data !== 'object') return { ok: false, error: 'Invalid sandbox result.' }
  const rec = data as Record<string, unknown>
  if (rec.type !== USER_CONTENT_MESSAGE) return { ok: false, error: 'Invalid sandbox result.' }
  if (rec.ok !== true) {
    return { ok: false, error: typeof rec.error === 'string' ? rec.error : 'Invalid class.' }
  }
  if (typeof rec.classSource !== 'string' || typeof rec.name !== 'string') {
    return { ok: false, error: 'Invalid sandbox result.' }
  }
  if (!CLASS_NAME.test(rec.name)) return { ok: false, error: 'Invalid class name.' }
  if (rec.classSource.length > MAX_CLASS_SOURCE) return { ok: false, error: 'Class source is too long.' }
  const classSource = rec.classSource.trim()
  if (!classSource.startsWith('class ')) return { ok: false, error: 'Sandbox did not return a class.' }
  if (!new RegExp(`\\bclass\\s+${rec.name}\\b`).test(classSource)) {
    return { ok: false, error: 'Class name mismatch.' }
  }
  return { ok: true, classSource, name: rec.name }
}

/** Builds the encode expression from plain strings. It does not evaluate them. */
export function classExpression(classSource: string, name: string, args: string): string {
  if (!CLASS_NAME.test(name)) throw new Error('Invalid class name.')
  return `\n          ${classSource} \n          new ${name}(${args})\n          `
}

function sourceOf(fn: unknown): string | undefined {
  if (typeof fn !== 'function') return undefined
  try {
    const source = Function.prototype.toString.call(fn)
    if (!source || source.includes('[native code]')) return undefined
    return source
  } catch {
    return undefined
  }
}

function ownFunction(target: object, name: string): string | undefined {
  try {
    const desc = Object.getOwnPropertyDescriptor(target, name)
    if (desc && 'value' in desc) return sourceOf(desc.value)
  } catch {
    return undefined
  }
  return undefined
}

/** Reads render's source. Does not call it. */
export function renderSourceOf(value: unknown): string | undefined {
  if (!value || (typeof value !== 'object' && typeof value !== 'function')) return undefined
  try {
    let proto: object | null = Object.getPrototypeOf(value)
    while (proto && proto !== Object.prototype && proto !== Function.prototype) {
      const found = ownFunction(proto, 'render')
      if (found) return found
      proto = Object.getPrototypeOf(proto)
    }
  } catch {
    return undefined
  }
  const ctor = (value as { constructor?: unknown }).constructor
  if (typeof ctor === 'function') return ownFunction(ctor, 'render')
  return undefined
}

/** JSON data for the frame. Functions and cycles are dropped. */
export function plainData(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object') return {}
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(value as object)) {
    const item = (value as Record<string, unknown>)[key]
    if (typeof item === 'function' || typeof item === 'symbol' || typeof item === 'undefined') continue
    try {
      const encoded = JSON.stringify(item, (_key, nested) =>
        typeof nested === 'bigint' ? nested.toString() : nested,
      )
      if (encoded === undefined) continue
      out[key] = JSON.parse(encoded) as unknown
    } catch {
      // Cyclic or unsupported values stay on the parent.
    }
  }
  return out
}
