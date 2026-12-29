import shell from './shell.html?raw'
import patchURL from './conditions.bin?url'
import meta from './versions.json'
import { restore } from './pack.js'
import { readGlb } from '../download.js'
import { start } from './view.js'

export function mountHaven(dialog, url, model, signal, progress, exit) {
  const frame = document.createElement('iframe')
  frame.title = 'Haven Apartment · Interactive viewer'
  frame.className = 'immersive-view'
  frame.allowFullscreen = true
  frame.hidden = true
  const loaded = [0, 0]
  const total = model.bytes + meta.patchBytes
  async function load(url, size, index) {
    const response = await fetch(url, { signal })
    return readGlb(response, size, (bytes) => {
      if (signal.aborted) return
      loaded[index] = bytes
      progress(loaded[0] + loaded[1], total)
    })
  }
  async function loadScene() {
    progress(0, total)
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
    // An isolated document keeps walk input, fullscreen and styles local to Haven.
    const opened = new Promise((resolve) => {
      frame.onload = resolve
    })
    frame.srcdoc = shell
    dialog.append(frame)
    await opened
    signal.throwIfAborted()
    frame.hidden = false
    frame.style.visibility = 'hidden'
    await start(frame.contentWindow, raw, signal, exit, meta.versions)
    signal.throwIfAborted()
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
