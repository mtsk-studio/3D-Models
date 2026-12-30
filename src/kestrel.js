import { createElement, ArrowLeft, Box, Download, ChevronDown, Plane, SlidersHorizontal } from 'lucide'
import { readTransfer } from './download.js'
import { trackLoading, paint } from './loading.js'
import './kestrel.css'

const release = 'https://github.com/mtsk-studio/3D-Models/releases/download/kestrel-v6/'
const icon = (shape) =>
  createElement(shape, { width: 18, height: 18, 'aria-hidden': 'true', 'stroke-width': 1.8 })

// Keep one WebGL context and one input owner at a time. The model and the
// flight scene are separate documents with their own rendering and audio lifecycles.
export function mountKestrel(dialog, glb, model, signal, progress, closeModel) {
  const root = document.createElement('section')
  root.className = 'immersive-view kestrel'
  root.style.visibility = 'hidden'
  root.setAttribute('aria-label', model.name)
  root.innerHTML = `
    <div class="k-bar">
      <button type="button" class="k-exit" aria-label="Back to library" title="Back to library"><span>Library</span></button>
      <strong>XF-29A <span>Kestrel</span></strong>
      <button type="button" class="k-rig" aria-label="Rig controls" aria-pressed="false" title="Show or hide model controls"><span>Rig controls</span></button>
      <details class="k-files">
        <summary aria-label="Downloads" title="Downloads"><span>Downloads</span></summary>
        <div class="k-menu">
          <a href="${release}Kestrel-Studio-Kit.zip" download>Complete kit <small>ZIP · 131 MB</small></a>
          <a class="k-glb" download="XF-29A-Kestrel.glb">Full aircraft <small>GLB · 69 MB</small></a>
          <a href="${release}Kestrel-Model-Only.glb" download>Model only <small>GLB · 50 MB</small></a>
        </div>
      </details>
      <button type="button" class="k-switch"></button>
    </div>
    <div class="k-stage">
      <div class="k-hint">Drag to orbit <i></i> Scroll or pinch to zoom</div>
      <div class="k-loading" role="status" hidden>
        <b></b><progress max="100" aria-label="Loading progress"></progress><span></span>
        <button type="button" hidden>Try again</button>
      </div>
    </div>`
  const find = (s) => root.querySelector(s)
  const change = find('.k-switch'),
    rig = find('.k-rig'),
    stage = find('.k-stage'),
    files = find('.k-files')
  const loading = find('.k-loading'),
    retry = loading.querySelector('button'),
    meter = loading.querySelector('progress')
  find('.k-exit').prepend(icon(ArrowLeft))
  find('.k-exit').onclick = closeModel
  find('.k-glb').href = glb
  rig.prepend(icon(SlidersHorizontal))
  files.querySelector('summary').prepend(icon(Download))
  files.querySelector('summary').append(icon(ChevronDown))
  files.querySelector('.k-menu').onclick = () => {
    files.open = false
  }
  root.addEventListener('pointerdown', (e) => {
    if (!files.contains(e.target)) files.open = false
  })
  dialog.append(root)

  let page,
    task,
    hangar,
    flying = false
  function releasePage() {
    if (!page) return
    const { frame, url, observer } = page
    page = null
    observer?.disconnect()
    const win = frame.contentWindow
    const sim = win?.flight
    if (sim) {
      sim.renderer.setAnimationLoop(null)
      sim.audio.dispose()
      sim.renderer.dispose()
    }
    // Hangar owns its pagehide cleanup. Detaching the frame releases
    // keyboard handlers and also stops any pending initialization.
    const renderer = sim?.renderer || win?.inspection?.renderer
    frame.remove()
    URL.revokeObjectURL(url)
    renderer?.forceContextLoss()
  }
  function setControls(visible) {
    rig.setAttribute('aria-pressed', String(visible))
    find('.k-hint').hidden = visible || flying
  }
  rig.onclick = () => {
    const doc = page?.frame.contentDocument
    if (!doc) return
    doc.getElementById('hide').click()
    page.frame.contentWindow.focus()
  }
  function report({ value, label, amount }) {
    loading.querySelector('b').textContent = label
    if (value === null) meter.removeAttribute('value')
    else meter.value = value
    loading.querySelector('span').textContent = [amount, value === null ? '' : value + '%']
      .filter(Boolean)
      .join(' · ')
  }
  function initialize(view, flight, transfer, abort) {
    const { frame } = view
    return new Promise((resolve, reject) => {
      const fail = () => reject(Error('Could not initialize ' + frame.title))
      const cancel = () => reject(abort.reason)
      const ready = () => {
        const win = frame.contentWindow,
          doc = frame.contentDocument
        if (!win || abort.aborted) return
        const boot = doc.querySelector(flight ? '#loading' : '#wait')
        if (boot?.textContent.includes('Unable to')) return fail()
        if (flight && boot) {
          const value = doc.querySelector('#progress')?.value || 0
          transfer.stage(
            87 + Math.round(value * 0.12),
            doc.querySelector('#task')?.textContent || 'Preparing flight…',
          )
        }
        if (flight ? win.flight?.frames && boot?.hidden : win.inspection) {
          view.observer?.disconnect()
          abort.removeEventListener('abort', cancel)
          win.removeEventListener('error', fail)
          if (!flight) {
            // Start with a clear studio view. Reveal the original timeline
            // and all camera presets through the gallery's Rig controls.
            const style = doc.createElement('style')
            style.textContent = '#return,.brand{display:none!important}header{justify-content:flex-end}'
            doc.head.append(style)
            doc.querySelector('#hide').click()
            const sync = () => setControls(!doc.body.classList.contains('clean'))
            view.observer = new MutationObserver(sync)
            view.observer.observe(doc.body, { attributes: true, attributeFilter: ['class'] })
            sync()
            win.addEventListener(
              'keydown',
              (e) => {
                if (e.key === 'Escape' && doc.body.classList.contains('clean')) {
                  e.preventDefault()
                  e.stopImmediatePropagation()
                  closeModel()
                }
              },
              true,
            )
          }
          win.addEventListener('pointerdown', () => {
            files.open = false
          })
          resolve()
        }
      }
      abort.addEventListener('abort', cancel, { once: true })
      frame.onerror = fail
      frame.onload = () => {
        if (abort.aborted) return
        const win = frame.contentWindow
        win.addEventListener('error', fail, { once: true })
        view.observer = new MutationObserver(ready)
        view.observer.observe(frame.contentDocument.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ['hidden', 'value'],
        })
        ready()
      }
      stage.prepend(frame)
    })
  }

  async function show(flight, first = false) {
    task?.abort()
    releasePage()
    task = new AbortController()
    const current = task
    const abort = AbortSignal.any([signal, current.signal])
    const timeout = setTimeout(() => current.abort(new Error('Viewer timed out')), 180000)
    const transfer = first ? progress : trackLoading(abort, report)
    files.open = false
    flying = flight
    find('strong').innerHTML = flight ? 'Flight <span>area</span>' : 'XF-29A <span>Kestrel</span>'
    change.replaceChildren(icon(flight ? Box : Plane), flight ? 'Back to model' : 'Enter flight')
    change.disabled = !flight
    rig.hidden = flight
    rig.disabled = true
    setControls(false)
    meter.hidden = false
    retry.hidden = true
    loading.hidden = first
    try {
      let data = flight ? null : hangar
      if (!data) {
        const size = flight ? model.flightBytes : model.viewerBytes
        const url = flight
          ? './interactive/kestrel-flight.html?v=' + model.flightVersion
          : './interactive/kestrel.html?v=' + model.viewerVersion
        const response = await fetch(url, { signal: abort, redirect: 'error' })
        data = await readTransfer(
          response,
          size,
          (n) => transfer.bytes(n, size, flight ? 'Loading flight area…' : 'Loading aircraft…'),
          'viewer',
        )
        if (!flight) hangar = data
      }
      abort.throwIfAborted()
      transfer.stage(87, flight ? 'Preparing flight…' : 'Building aircraft…')
      await paint()
      abort.throwIfAborted()
      const frame = document.createElement('iframe')
      frame.title = flight ? 'Kestrel flight simulator' : 'Kestrel model inspector'
      frame.allow = 'fullscreen'
      frame.style.visibility = 'hidden'
      const url = URL.createObjectURL(new Blob([data], { type: 'text/html;charset=utf-8' }))
      frame.src = url
      page = { frame, url }
      await initialize(page, flight, transfer, abort)
      abort.throwIfAborted()
      await transfer.finish()
      dialog.classList.add('immersive')
      root.style.visibility = ''
      frame.style.visibility = ''
      loading.hidden = true
      rig.disabled = false
      change.disabled = false
      frame.contentWindow.focus()
    } catch (error) {
      if (task !== current || signal.aborted) return
      releasePage()
      if (first) throw error
      meter.hidden = true
      retry.hidden = false
      retry.onclick = () => show(flight)
      loading.querySelector('b').textContent = flight
        ? 'Flight area unavailable'
        : 'Aircraft unavailable'
      loading.querySelector('span').textContent = 'Check your connection and WebGL 2 support.'
      console.warn(error)
    } finally {
      clearTimeout(timeout)
    }
  }
  change.onclick = () => show(!flying)
  return {
    ready: show(false, true),
    dispose() {
      task?.abort()
      task = null
      releasePage()
      hangar = null
      root.remove()
      dialog.classList.remove('immersive')
    },
  }
}
