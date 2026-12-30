// Load only the selected self-contained experience.
export function mountNightshift(dialog, model, signal, closeModel) {
  const frame = document.createElement('iframe')
  frame.title = model.name
  frame.className = 'immersive-view'
  frame.style.visibility = 'hidden'
  frame.allowFullscreen = true
  frame.allow = 'fullscreen'
  const url = new URL('./interactive/' + model.id + '.html', location.href)
  url.searchParams.set('gallery', model.version)
  let timer, listener, cancel
  const ready = new Promise((resolve, reject) => {
    cancel = () => reject(new DOMException('Viewer closed', 'AbortError'))
    listener = (event) => {
      if (signal.aborted || event.origin !== location.origin || event.source !== frame.contentWindow)
        return
      if (event.data === 'night:ready') {
        clearTimeout(timer)
        dialog.classList.add('immersive')
        frame.style.visibility = ''
        frame.contentWindow.focus()
        resolve()
      } else if (event.data === 'night:exit') closeModel()
      else if (event.data === 'night:error') reject(new Error('Store viewer unavailable'))
    }
    window.addEventListener('message', listener)
    signal.addEventListener('abort', cancel, { once: true })
    timer = setTimeout(() => reject(new Error('Store viewer timed out')), 180000)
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
