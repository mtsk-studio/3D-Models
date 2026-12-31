import shell from './shell.html?raw'
import patchURL from './conditions.bin?url'
import meta from './versions.json'
import { restore } from './pack.js'
import { paint } from '../loading.js'
import { readTransfer, fetchModel, transferSize } from '../download.js'
import { start } from './view.js'

export function mountHaven(dialog, url, model, signal, progress, exit) {
  const frame = document.createElement('iframe')
  frame.title = 'Haven Apartment · Interactive viewer'
  frame.className = 'immersive-view'
  frame.allowFullscreen = true
  frame.hidden = true
  const loaded = [0, 0]
  const total = transferSize(model) + meta.patchBytes
  async function load(url, size, index) {
    const update = (bytes) => {
      if (signal.aborted) return
      loaded[index] = bytes
      progress.bytes(loaded[0] + loaded[1], total)
    }
    if (index === 0) return fetchModel(url, model, signal, update)
    return readTransfer(await fetch(url, { signal }), size, update)
  }
  async function loadScene() {
    const [base, patch] = await Promise.all([
      load(url, model.bytes, 0),
      load(patchURL, meta.patchBytes, 1),
    ])
    signal.throwIfAborted()
    const hash = await crypto.subtle.digest('SHA-256', base)
    const hex = Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, '0')).join('')
    if (hex !== meta.versions[1].hash) throw Error('Haven GLB does not match the scene')
    return restore(base, patch)
  }
  async function ready() {
    const raw = await loadScene()
    signal.throwIfAborted()
    progress.stage(92, 'Building scene…')
    await paint()
    signal.throwIfAborted()
    // An isolated document keeps walk input, fullscreen and styles local to Haven.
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
    await start(frame.contentWindow, raw, signal, exit, meta.versions)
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
