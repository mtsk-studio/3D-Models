import { Vector3 } from 'three'
import { Cloud, Lightbulb, TrainTrack, RotateCcw, Info, Gauge } from 'lucide'
import { $, icon, mark, options, toggle, range } from './rig-ui.js'
import { bindTaps, selectMeshes } from './rig-taps.js'
import { locomotiveMotion } from './midnight-motion.js'

const html = `
 <div id="rig-tabs">${options('Locomotive controls', ['Drive', 'Details'])}</div>
 <div id="express">
  <div class="rig-top"><b>Driving wheels</b><span id="rpm" role="status"></span></div>
  <div id="rig-speed">${options('Direction', ['Reverse', 'Stop', 'Forward'])}</div>
  ${range('drive-speed', 'Speed', 25, 200, 5)}
  ${range('crank', 'Cycle', 0, 360)}
  ${toggle('steam', 'Chimney steam')}
  ${toggle('lights', 'Lamps and firebox')}
  ${toggle('track', 'Show track')}
  <p class="rig-help">Tap a wheel, chimney, lamp, firebox or red front grille to operate it. Drag Cycle to pause and inspect the linkage.</p>
  <button id="rig-reset">Reset rig</button>
 </div>`
export function attachRig(context) {
  const { object, animations, renderer, setView, request, onInteract } = context
  const rig = locomotiveMotion(
    object,
    animations,
    matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const { state } = rig
  const views = $('#rig-views'),
    panel = $('#rig-panel')
  panel.innerHTML = html
  // The original steam is almost transparent on a pale background. Brighten
  // the existing textured puffs without adding geometry or modifying the GLB.
  object.getObjectByName('Steam').traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = false
    o.raycast = () => {} // The GLB marks the translucent vapour as non-selectable.
    o.material.color.set(0xffffff)
    o.material.opacity = 0.39
    o.material.depthWrite = false
  })
  const seat = object.getObjectByName('Driver_Seat').getWorldPosition(new Vector3())
  const gauges = new Vector3(-0.77, 2.73, 0)
  const cameras = {
    Full: {},
    Wheels: { center: new Vector3(2.95, 1.1, 0.95), normal: new Vector3(0.14, 0.12, 1), scale: 0.39 },
    Front: { center: new Vector3(7.12, 2.38, 0), normal: new Vector3(1, 0.13, 0.43), scale: 0.38 },
    Cab: {
      center: gauges,
      normal: seat.add(new Vector3(-0.45, 0.62, 0.74)).sub(gauges),
      distance: 1.58,
      lens: 85,
    },
  }
  views.innerHTML = options('Locomotive viewpoint', Object.keys(cameras))
  function select(id, value) {
    for (const b of $(id).querySelectorAll('button')) mark(b, b.dataset.value === value)
  }
  function aim(name) {
    onInteract()
    select('#rig-views', name)
    $('#tip').classList.toggle('over-model', name !== 'Full')
    setView(cameras[name])
  }
  for (const b of views.querySelectorAll('button')) b.onclick = () => aim(b.dataset.value)
  select('#rig-views', 'Full')
  const tabs = panel.querySelectorAll('#rig-tabs button')
  tabs.forEach((b, i) => {
    b.prepend(icon(i ? Info : Gauge))
    b.onclick = () => {
      select('#rig-tabs', b.dataset.value)
      $('#stats').hidden = $('#desc').hidden = !i
      $('#express').hidden = Boolean(i)
    }
  })
  tabs[0].click()
  const speed = $('#drive-speed'),
    crank = $('#crank')
  function slider(input, value, label) {
    input.value = value
    input.nextElementSibling.textContent = label
    input.setAttribute('aria-valuetext', label)
  }
  function cycle() {
    const degrees = Math.round(state.position * 360)
    if (crank.getAttribute('aria-valuetext') !== degrees + '°') slider(crank, degrees, degrees + '°')
  }
  const systems = { steam: Cloud, lights: Lightbulb, track: TrainTrack }
  function sync() {
    const mode = state.drive ? (state.direction === 1 ? 'Forward' : 'Reverse') : 'Stop'
    select('#rig-speed', mode)
    $('#rpm').textContent = state.drive ? mode : 'Stopped'
    const percent = Math.round(state.speed * 100)
    slider(speed, percent, percent + '%')
    cycle()
    for (const id in systems) $('#' + id).setAttribute('aria-checked', state[id])
    renderer.shadowMap.needsUpdate = true
    request()
  }
  for (const b of panel.querySelectorAll('#rig-speed button')) {
    b.onclick = () => {
      const mode = b.dataset.value
      if (mode !== 'Stop') state.direction = mode === 'Reverse' ? -1 : 1
      rig.setSystem('drive', mode !== 'Stop')
      sync()
    }
  }
  speed.oninput = () => {
    state.speed = +speed.value / 100
    sync()
  }
  crank.oninput = () => {
    rig.setSystem('drive', false)
    rig.seek(+crank.value / 360)
    sync()
  }
  function operate(id) {
    rig.setSystem(id, !state[id])
    sync()
  }
  for (const [key, glyph] of Object.entries(systems)) {
    const b = $('#' + key)
    b.prepend(icon(glyph, 17))
    b.onclick = () => operate(key)
  }
  bindTaps(context, operate)
  $('#rig-reset').prepend(icon(RotateCcw, 14))
  $('#rig-reset').onclick = () => {
    rig.reset()
    sync()
    aim('Full')
  }
  sync()
  return {
    advance(dt) {
      const running = rig.advance(dt)
      if (state.drive) {
        cycle()
        renderer.shadowMap.needsUpdate = true
      }
      return running
    },
    dispose() {
      panel.replaceChildren()
      views.replaceChildren()
      $('#tip').classList.remove('over-model')
      $('#desc').hidden = $('#stats').hidden = false
    },
  }
}
attachRig.assets = ({ scene, parser }) => ({
  selected: selectMeshes(parser, scene.getObjectByName('Midnight_Express').userData.controls.bindings),
})
