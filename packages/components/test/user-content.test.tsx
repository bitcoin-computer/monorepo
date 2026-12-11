// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { createRef } from 'react'
import { RenderEmbed } from '../src/user-content/RenderEmbed'
import { UserContentFrame } from '../src/user-content/UserContentFrame'
import {
  USER_CONTENT_SANDBOX,
  classExpression,
  isOpaqueSandboxEvent,
  plainClassResult,
  plainData,
  liveUserContentOrigin,
  readUserContentOrigin,
  renderSourceOf,
} from '../src/user-content/sandbox'

afterEach(() => {
  cleanup()
  delete (window as unknown as { __BC_PUBLIC_CONFIG__?: unknown }).__BC_PUBLIC_CONFIG__
  delete (window as unknown as { __BC_APP_CONFIG__?: unknown }).__BC_APP_CONFIG__
})

describe('user-content sandbox', () => {
  it('reads the origin from config and has no built-in host', () => {
    expect(readUserContentOrigin({})).toBeUndefined()
    expect(readUserContentOrigin({ USER_CONTENT_ORIGIN: 'https://apps.example/path' })).toBe(
      'https://apps.example',
    )
  })

  it('accepts only an opaque frame message', () => {
    const frame = {}
    expect(isOpaqueSandboxEvent({ source: frame, origin: 'null' }, frame)).toBe(true)
    expect(isOpaqueSandboxEvent({ source: frame, origin: 'https://apps.example' }, frame)).toBe(
      false,
    )
    expect(isOpaqueSandboxEvent({ source: {}, origin: 'null' }, frame)).toBe(false)
  })

  it('keeps class results as plain data and does not evaluate them', () => {
    const good = plainClassResult({
      type: 'bc-user-content',
      ok: true,
      classSource: 'class Counter extends Contract {}',
      name: 'Counter',
    })
    expect(good).toEqual({
      ok: true,
      classSource: 'class Counter extends Contract {}',
      name: 'Counter',
    })
    expect(classExpression('class Counter extends Contract {}', 'Counter', '')).toContain(
      'new Counter()',
    )
    expect(plainClassResult({ type: 'bc-user-content', ok: true, classSource: 'nope', name: 'X' }).ok).toBe(
      false,
    )
  })

  it('reads render source without calling it', () => {
    let calls = 0
    const object = Object.create({
      render() {
        calls += 1
        return 'ran'
      },
      n: 1,
    })
    object.n = 4
    object.skip = () => 'no'
    expect(renderSourceOf(object)).toContain('render()')
    expect(calls).toBe(0)
    expect(plainData(object)).toEqual({ n: 4 })
  })

  it('reads USER_CONTENT_ORIGIN from the app config script', () => {
    ;(window as unknown as { __BC_APP_CONFIG__?: { USER_CONTENT_ORIGIN: string } }).__BC_APP_CONFIG__ =
      { USER_CONTENT_ORIGIN: 'https://apps.example/sandbox' }
    expect(liveUserContentOrigin()).toBe('https://apps.example')
  })

  it('uses one sandbox attribute for playground and render embeds', () => {
    ;(window as unknown as { __BC_PUBLIC_CONFIG__?: { USER_CONTENT_ORIGIN: string } }).__BC_PUBLIC_CONFIG__ =
      { USER_CONTENT_ORIGIN: 'https://apps.example' }
    const frameRef = createRef<HTMLIFrameElement>()
    render(
      <>
        <UserContentFrame
          origin="https://apps.example"
          title="Playground sandbox"
          frameRef={frameRef}
          hidden
        />
        <RenderEmbed renderSource="render() { return 'hi' }" state={{}} />
      </>,
    )
    const frames = [...document.querySelectorAll('iframe')]
    expect(frames).toHaveLength(2)
    expect(frames[0].getAttribute('sandbox')).toBe(USER_CONTENT_SANDBOX)
    expect(frames[0].getAttribute('sandbox')).toBe('allow-scripts')
    expect(frames[1].getAttribute('sandbox')).toBe(frames[0].getAttribute('sandbox'))
    expect(frames[0].getAttribute('sandbox')).not.toContain('allow-same-origin')
    expect(frames[0].getAttribute('src')).toBe('https://apps.example/sandbox.html')
    expect(frames[1].getAttribute('src')).toBe(frames[0].getAttribute('src'))
    expect(frames[0].getAttribute('title')).toBe('Playground sandbox')
    expect(frames[1].getAttribute('title')).toBe('App')
  })
})
