import { readTransfer } from './download.js'
import { paint } from './loading.js'

export function mountInteractive(dialog, model, signal, progress, closeModel) {
  const elevator = model.rig === 'ascend'
  const channel = ['nightshift', 'nocturne'].includes(model.rig) ? 'night' : model.rig
  const frame = document.createElement('iframe')
  frame.title = model.name
  frame.className = 'immersive-view'
  frame.style.visibility = 'hidden'
  frame.allow = 'fullscreen'
  const url = new URL(
    elevator ? './ascend/index.html' : './interactive/' + model.id + '.html',
    location.href,
  )
  url.searchParams.set('gallery', model.viewerVersion || model.version)
  let timer, listener, cancel, objectURL
  async function open() {
    // ASCEND needs its relative module URLs. Older catalog snapshots may also
    // lack a viewer size, so leave navigation to the browser in those cases.
    if (elevator || !model.viewerBytes) {
      progress.stage(5, 'Opening viewer…')
      frame.src = url.href
    } else {
      // Stream the self-contained HTML once. Its downloadable GLB is a
      // separate asset and is never fetched to open the interactive editor.
      const response = await fetch(url, { signal, redirect: 'error' })
      const data = await readTransfer(
        response,
        model.viewerBytes,
        (loaded) => progress.bytes(loaded, model.viewerBytes, 'Loading viewer…'),
        'viewer',
      )
      signal.throwIfAborted()
      progress.stage(90, 'Building scene…')
      await paint()
      signal.throwIfAborted()
      objectURL = URL.createObjectURL(new Blob([data], { type: 'text/html;charset=utf-8' }))
      // Blob URLs accept a fragment but cannot carry a query string.
      frame.src = objectURL + '#gallery'
    }
    if (!elevator) frame.onload = () => progress.stage(96, 'Starting controls…')
    dialog.append(frame)
  }
  const initialized = new Promise((resolve, reject) => {
    cancel = () => reject(new DOMException('Viewer closed', 'AbortError'))
    listener = (event) => {
      if (signal.aborted || event.origin !== location.origin || event.source !== frame.contentWindow)
        return
      if (event.data === channel + ':ready') resolve()
      else if (event.data === channel + ':exit') closeModel()
      else if (event.data === channel + ':error') reject(new Error(model.name + ' viewer unavailable'))
      else if (elevator) {
        if (event.data === 'ascend:document') progress.stage(20, 'Loading elevator controls…')
        if (event.data === 'ascend:building') progress.stage(60, 'Building elevator…')
        if (event.data === 'ascend:rendering') progress.stage(90, 'Rendering elevator…')
      }
    }
    window.addEventListener('message', listener)
    signal.addEventListener('abort', cancel, { once: true })
    timer = setTimeout(
      () => reject(new Error(model.name + ' viewer timed out')),
      elevator ? 60000 : 180000,
    )
    open().catch(reject)
  })
  return {
    ready: initialized.then(async () => {
      clearTimeout(timer)
      await progress.finish()
      // The small hosted viewer reuses the gallery download. The portable
      // version has the model inside it and owns its Save GLB action.
      if (model.rig === 'last-orbit' && model.offlineBytes) {
        const button = frame.contentDocument.getElementById('saveGLB')
        button.lastChild.textContent = 'Download'
        button.title = 'Save Last Orbit with all four states, textures, lightning, sound and GLB'
        button.onclick = () => dialog.querySelector('#download').click()
        button.hidden = false
      }
      dialog.classList.add('immersive')
      frame.style.visibility = ''
      frame.contentWindow.focus()
    }),
    dispose() {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      window.removeEventListener('message', listener)
      frame.remove()
      if (objectURL) URL.revokeObjectURL(objectURL)
      dialog.classList.remove('immersive')
    },
  }
}
