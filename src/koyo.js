import { Raycaster, Vector2, Vector3 } from 'three'
import { Bell, Flower2, DoorOpen, Lightbulb, Volume2, RotateCcw, Info, SlidersHorizontal } from 'lucide'
import { $, icon, mark, options, toggle } from './rig-ui.js'
import { shrineMotion } from './koyo-motion.js'

const html = `
  <div id="rig-tabs">${options('Shrine controls', ['Controls', 'Details'])}</div>
  <div id="shrine">
    <button id="ring-bell">Ring bell</button>
    ${toggle('doors', 'Open screens')}
    ${toggle('lights', 'Lanterns')}
    ${toggle('petals', 'Falling petals')}
    ${toggle('sound', 'Bell sound')}
    <p class="rig-help" role="status" id="shrine-hint"></p>
    <button id="rig-reset">Reset rig</button>
  </div>
`
// Resolve the GLB's node selectors and embedded MP3 while the parser owns the buffer.
async function assets({ scene, parser }) {
  const { bindings, ringAudio } = scene.getObjectByName('Koyo').userData.controls
  const selected = new Map()
  for (const [object, meta] of parser.associations) {
    if (meta.nodes === undefined) continue
    for (const [name, { nodes }] of Object.entries(bindings)) {
      if (nodes.includes(meta.nodes))
        object.traverse((child) => {
          if (child.isMesh) selected.set(child, name)
        })
    }
  }
  const bytes = await parser.getDependency('bufferView', ringAudio.bufferView)
  return { selected, sound: new Blob([bytes], { type: ringAudio.mimeType }) }
}

export function attachRig({
  object,
  animations,
  assets,
  camera,
  renderer,
  signal,
  setView,
  request,
  onInteract,
}) {
  const rig = shrineMotion(object, animations)
  const { state } = rig
  const panel = $('#rig-panel'),
    views = $('#rig-views')
  panel.innerHTML = html
  const presets = {
    Full: {},
    Porch: {
      center: new Vector3(0, 5.02, -1.26),
      normal: new Vector3(0.32, 0.02, 1),
      distance: 3.65,
      lens: 65,
    },
    Bell: {
      center: new Vector3(0, 5.65, 0.03),
      normal: new Vector3(-0.34, -0.16, 1),
      distance: 2.34,
      lens: 66,
    },
    Gate: { center: new Vector3(0, 2.4, 6.7), normal: new Vector3(-0.28, 0.075, 1), scale: 0.259 },
  }
  views.innerHTML = options('Shrine viewpoint', Object.keys(presets))
  function aim(name) {
    for (const b of views.querySelectorAll('button')) mark(b, b.dataset.value === name)
    $('#tip').classList.toggle('over-model', name !== 'Full')
    onInteract()
    setView(presets[name])
  }
  for (const b of views.querySelectorAll('button')) {
    b.onclick = () => aim(b.dataset.value)
    mark(b, b.dataset.value === 'Full')
  }
  const tabs = panel.querySelectorAll('#rig-tabs button')
  tabs.forEach((button, i) => {
    button.prepend(icon(i ? Info : SlidersHorizontal))
    button.onclick = () => {
      tabs.forEach((b) => mark(b, b === button))
      $('#stats').hidden = $('#desc').hidden = !i
      $('#shrine').hidden = Boolean(i)
    }
  })
  tabs[0].click()
  const hint = $('#shrine-hint')
  const instructions =
    'Tap a lantern, maple canopy, sliding screen or bell rope to interact with the shrine.'
  const url = URL.createObjectURL(assets.sound)
  const audio = new Audio(url)
  audio.preload = 'auto'
  const bell = $('#ring-bell')
  bell.prepend(icon(Bell, 18))
  let start = 0
  function ring() {
    start = performance.now()
    state.bell = 0
    hint.textContent = 'The shrine bell is ringing.'
    audio.pause()
    audio.currentTime = 0
    if (state.sound)
      audio.play().catch((e) => {
        if (!signal.aborted && e.name !== 'AbortError')
          hint.textContent = 'Bell audio unavailable in this browser.'
      })
    request()
  }
  function change(id, active) {
    if (id === 'sound') {
      state.sound = active
      if (!active) audio.pause()
    } else rig.toggle(id, active)
    $('#' + id).setAttribute('aria-checked', active)
    renderer.shadowMap.needsUpdate = true
    request()
  }
  const switches = { doors: DoorOpen, lights: Lightbulb, petals: Flower2, sound: Volume2 }
  for (const [key, glyph] of Object.entries(switches)) {
    const button = $('#' + key)
    button.prepend(icon(glyph, 17))
    button.onclick = () => change(key, !state[key])
  }
  bell.onclick = ring
  function reset() {
    audio.pause()
    rig.reset()
    hint.textContent = instructions
    for (const key in switches) change(key, key === 'lights' || key === 'sound')
    request()
  }
  $('#rig-reset').prepend(icon(RotateCcw, 14))
  $('#rig-reset').onclick = () => {
    reset()
    aim('Full')
  }
  reset()

  // Ignore orbit gestures. Raycast only on a short single-pointer tap, and stop
  // at the front visible surface so a wall cannot trigger a hidden door.
  const ray = new Raycaster(),
    point = new Vector2(),
    canvas = renderer.domElement
  let down = null
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      down = e.isPrimary && e.button === 0 ? e : null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointercancel',
    () => {
      down = null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (down && Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 5) down = null
    },
    { signal },
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (!down || e.pointerId !== down.pointerId) return
      down = null
      const rect = canvas.getBoundingClientRect()
      point.set(
        (2 * (e.clientX - rect.left)) / rect.width - 1,
        1 - (2 * (e.clientY - rect.top)) / rect.height,
      )
      camera.updateMatrixWorld()
      ray.setFromCamera(point, camera)
      const hit = ray.intersectObject(object, true).find((h) => h.object.matrixWorld.determinant() !== 0)
      const action = assets.selected.get(hit?.object)
      if (!action) return
      if (action === 'bell') ring()
      else change(action, !state[action])
    },
    { signal },
  )
  return {
    advance(dt) {
      const ringing = state.bell !== null
      if (ringing)
        state.bell =
          state.sound && !audio.paused && audio.currentTime > 0
            ? audio.currentTime
            : (performance.now() - start) / 1000
      const changed = rig.advance(dt)
      if (changed) renderer.shadowMap.needsUpdate = true
      if (ringing && state.bell === null) hint.textContent = instructions
      return changed || state.petals
    },
    dispose() {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
      URL.revokeObjectURL(url)
      panel.replaceChildren()
      views.replaceChildren()
      $('#tip').classList.remove('over-model')
      $('#desc').hidden = $('#stats').hidden = false
    },
  }
}
attachRig.assets = assets
