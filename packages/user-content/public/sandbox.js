import { callRender, inspectClass, refusesWalletEmbedder, renderMessage } from './runner.js'

const MESSAGE = 'bc-user-content'

function refusedOrigin() {
  const meta = document.querySelector('meta[name="bc-refuse-embedder"]')
  return meta instanceof HTMLMetaElement ? meta.content : ''
}

function post(body) {
  parent.postMessage({ type: MESSAGE, ...body }, '*')
}

function paint(value) {
  const root = document.getElementById('app')
  if (!root) return
  root.replaceChildren()
  if (typeof value === 'string') root.innerHTML = value
  else if (value instanceof Node) root.append(value)
}

function probe() {
  let storage = 'threw'
  try {
    const value = parent.localStorage.getItem('parent-secret')
    storage = value == null ? 'null' : 'readable'
  } catch {
    storage = 'threw'
  }
  let cookie = 'threw'
  try {
    void parent.document.cookie
    cookie = 'readable'
  } catch {
    cookie = 'threw'
  }
  post({ action: 'probe', origin: self.origin, storage, cookie })
}

if (refusesWalletEmbedder(document.referrer, refusedOrigin())) {
  document.body.textContent = 'The wallet cannot embed this page.'
} else if (new URLSearchParams(location.search).get('probe') === '1') {
  probe()
} else {
  window.addEventListener('message', (event) => {
    if (event.source !== parent) return
    const data = event.data
    if (!data || data.type !== MESSAGE) return
    if (data.action === 'ping') {
      post({ action: 'ready' })
      return
    }
    if (typeof data.id !== 'string') return
    if (data.action === 'inspect-class') {
      post({ id: data.id, action: 'inspect-class', ...inspectClass(data.code) })
      return
    }
    if (data.action === 'render') {
      const outcome = callRender(data.renderSource, data.state)
      if (outcome.ok) paint(outcome.value)
      post({ id: data.id, action: 'render', ...renderMessage(outcome) })
    }
  })
  post({ action: 'ready' })
}
