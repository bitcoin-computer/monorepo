localStorage.setItem('parent-secret', 'do-not-leak')
document.cookie = 'parent-cookie=do-not-leak; path=/'
const frame = document.createElement('iframe')
frame.setAttribute('sandbox', 'allow-scripts')
frame.title = 'probe'
window.addEventListener('message', (event) => {
  const out = document.getElementById('out')
  if (!out) return
  if (event.source !== frame.contentWindow) {
    out.textContent = 'wrong-source'
    return
  }
  if (event.origin !== 'null') {
    out.textContent = 'origin-not-opaque'
    return
  }
  out.textContent = JSON.stringify(event.data)
})
frame.src = '/sandbox.html?probe=1'
document.body.append(frame)
