import shell from './shell.html?raw'

import meta from './files.json'

import { paint } from '../loading.js'
import { fetchModel, transferSize } from '../download.js'
import { start } from './view.js'

export function mountTitan(dialog, url, model, signal, progress, exit) {
  const frame = document.createElement('iframe')
  frame.title = 'TITAN T30 · Interactive viewer'
  frame.className = 'immersive-view'
  frame.allowFullscreen = true
  frame.hidden = true
  async function loadScene() {
    const size = transferSize(model)
    const base = await fetchModel(url, model, signal, (n) => progress.bytes(n, size))
    signal.throwIfAborted()
    const hash = await crypto.subtle.digest('SHA-256', base)
    const hex = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
    if (hex !== meta.hash) throw Error('TITAN GLB does not match the scene')
    return base
  }
  async function ready() {
    const raw = await loadScene()
    signal.throwIfAborted()
    progress.stage(92, 'Building scene…')
    await paint()
    signal.throwIfAborted()
    // An isolated document keeps driving input, fullscreen and styles local to TITAN.
    const opened = new Promise((resolve) => {
      frame.onload = resolve
      signal.addEventListener('abort', resolve, { once: true })
    })
    frame.srcdoc = shell
    dialog.append(frame)
    await opened
    signal.throwIfAborted()
    frame.hidden = false
    frame.style.visibility = 'hidden'
    await start(frame.contentWindow, raw, signal, exit)
    signal.throwIfAborted()
    await progress.finish()
    dialog.classList.add('immersive')
    frame.style.visibility = ''
    frame.contentWindow.focus()
  }
  return {
    ready: ready(),
    dispose() {
      frame.remove()
      dialog.classList.remove('immersive')
    },
  }
}
