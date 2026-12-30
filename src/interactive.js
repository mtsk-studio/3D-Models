// Load only the selected self-contained experience.
export function mountInteractive(dialog, model, signal, closeModel) {
  const channel = ['grip', 'port-azura'].includes(model.rig) ? model.rig : 'night'
  const frame = document.createElement('iframe')
  frame.title = model.name
  frame.className = 'immersive-view'
  frame.style.visibility = 'hidden'
  frame.allow = 'fullscreen'
  const url = new URL('./interactive/' + model.id + '.html', location.href)
  url.searchParams.set('gallery', model.viewerVersion || model.version)
  let timer, listener, cancel
  const ready = new Promise((resolve, reject) => {
    cancel = () => reject(new DOMException('Viewer closed', 'AbortError'))
    listener = (event) => {
      if (signal.aborted || event.origin !== location.origin || event.source !== frame.contentWindow)
        return
      if (event.data === channel + ':ready') {
        clearTimeout(timer)
        dialog.classList.add('immersive')
        frame.style.visibility = ''
        frame.contentWindow.focus()
        resolve()
      } else if (event.data === channel + ':exit') closeModel()
      else if (event.data === channel + ':error') reject(new Error(model.name + ' viewer unavailable'))
    }
    window.addEventListener('message', listener)
    signal.addEventListener('abort', cancel, { once: true })
    timer = setTimeout(() => reject(new Error(model.name + ' viewer timed out')), 180000)
    frame.src = url.href
    dialog.append(frame)
  })
  return {
    ready,
    dispose() {
      clearTimeout(timer)
      signal.removeEventListener('abort', cancel)
      window.removeEventListener('message', listener)
      frame.remove()
      dialog.classList.remove('immersive')
    },
  }
}
