// The elevator is procedural. Load the editor only when its card opens.
export function mountAscend(dialog, model, signal, closeModel) {
  const frame = document.createElement('iframe')
  frame.title = 'ASCEND · Interactive elevator'
  frame.className = 'immersive-view'
  frame.style.visibility = 'hidden'
  frame.allowFullscreen = true
  const url = new URL('./ascend/index.html', location.href)
  url.searchParams.set('gallery', model.version)
  let timer, listener, cancel
  const ready = new Promise((resolve, reject) => {
    cancel = () => reject(new DOMException('Viewer closed', 'AbortError'))
    listener = (event) => {
      if (signal.aborted || event.origin !== location.origin || event.source !== frame.contentWindow)
        return
      if (event.data === 'ascend:ready') {
        clearTimeout(timer)
        dialog.classList.add('immersive')
        frame.style.visibility = ''
        frame.contentWindow.focus()
        resolve()
      } else if (event.data === 'ascend:exit') closeModel()
      else if (event.data === 'ascend:error') reject(new Error('Elevator viewer unavailable'))
    }
    window.addEventListener('message', listener)
    signal.addEventListener('abort', cancel, { once: true })
    timer = setTimeout(() => reject(new Error('Elevator viewer timed out')), 60000)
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
