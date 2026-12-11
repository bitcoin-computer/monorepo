/** User code runs only in this file, inside the user-content origin. */

function contractStub() {
  if (typeof globalThis.Contract !== 'function') {
    globalThis.Contract = class Contract {}
  }
  return globalThis.Contract
}

export function inspectClass(code) {
  const Contract = contractStub()
  const source = String(code ?? '').trim()
  if (!source) return { ok: false, error: 'Class source is empty.' }
  let dynamicClass
  try {
    dynamicClass = new Function(`return (${source})`)()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid class.' }
  }
  if (!(typeof dynamicClass === 'function' && dynamicClass.prototype instanceof Contract)) {
    return {
      ok: false,
      error: 'Please check the code you provided — class must extend Contract.',
    }
  }
  return {
    ok: true,
    classSource: Function.prototype.toString.call(dynamicClass).trim(),
    name: dynamicClass.name,
  }
}

/** Turns a method's toString() into a function expression. */
export function functionExpression(source) {
  const trimmed = String(source ?? '').trim()
  if (!trimmed) throw new Error('render source is empty.')
  if (/^(async\s+)?function\b/.test(trimmed)) return trimmed
  if (trimmed.startsWith('(') || trimmed.startsWith('async(') || trimmed.startsWith('async (')) {
    return trimmed
  }
  if (trimmed.startsWith('async ')) return `async function ${trimmed.slice('async '.length)}`
  return `function ${trimmed}`
}

export function callRender(renderSource, state) {
  let expr
  try {
    expr = functionExpression(renderSource)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid render.' }
  }
  let fn
  try {
    fn = new Function(`return (${expr})`)()
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Invalid render.' }
  }
  if (typeof fn !== 'function') return { ok: false, error: 'render is not a function.' }
  try {
    const value = fn.call(state && typeof state === 'object' ? state : {})
    return { ok: true, value }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'render failed.' }
  }
}

/** Reply posted to the embedder. The render result stays in the frame. */
export function renderMessage(outcome) {
  if (outcome.ok === true) return { ok: true, rendered: true }
  return {
    ok: false,
    rendered: false,
    error: typeof outcome.error === 'string' ? outcome.error : 'render failed.',
  }
}

export function refusesWalletEmbedder(referrer, refusedOrigin) {
  if (!refusedOrigin || !referrer) return false
  try {
    return new URL(referrer).origin === new URL(refusedOrigin).origin
  } catch {
    return false
  }
}
