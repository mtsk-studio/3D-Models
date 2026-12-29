import {
  Vector3,
  Color,
  MathUtils,
  CanvasTexture,
  Sprite,
  SpriteMaterial,
  AdditiveBlending,
} from 'three'
import {
  createElement,
  Lightbulb,
  PanelsTopLeft,
  DoorOpen,
  RotateCcw,
  Upload,
  Play,
  Eye,
  Gauge,
  Grab,
  UserRound,
  Info,
} from 'lucide'
import { createRig, joints } from './aegis-motion.js'
import { pilotSeat } from './aegis-pilot.js'
import './aegis.css'

const $ = (s) => document.querySelector(s)
const icon = (type, size = 16) =>
  createElement(type, { width: size, height: size, 'stroke-width': 1.9, 'aria-hidden': 'true' })
const mark = (button, value) => button.setAttribute('aria-pressed', String(value))
const options = (name, items) =>
  '<div class="rig-options" role="group" aria-label="' +
  name +
  '">' +
  items.map((item) => '<button data-value="' + item + '">' + item + '</button>').join('') +
  '</div>'
const toggle = (id, label) =>
  '<button class="rig-toggle" id="' + id + '" role="switch">' + label + '<span></span></button>'
const range = (id, label, min, max, step = 1) =>
  '<label class="rig-range" for="' +
  id +
  '">' +
  label +
  '<input id="' +
  id +
  '" type="range" min="' +
  min +
  '" max="' +
  max +
  '" step="' +
  step +
  '"/><output for="' +
  id +
  '"></output></label>'
const panelHtml = `
  <div id="rig-tabs">${options('Aegis controls', ['Drive', 'Arms', 'Pilot', 'Details'])}</div>
  <div data-pane="Drive">
    <div class="rig-top"><b>Propellers</b><span id="rpm"></span></div>
    <div id="rig-speed">${options('Drive mode', ['Reverse', 'Stop', 'Cruise'])}</div>
    ${range('throttle', 'Throttle', -100, 100)}
    <div id="thrusters">${['Port', 'Main', 'Starboard'].map((x) => '<button aria-label="' + x + ' propeller" data-motor="' + x + '"><i></i>' + x + '</button>').join('')}</div>
    ${toggle('hatch', 'Open top hatch')}
    ${toggle('lamps', 'Floodlights')}
    ${toggle('instruments', 'Cockpit power')}
  </div>
  <div data-pane="Arms" hidden>
    <div id="arm-side">${options('Manipulator', ['Port', 'Starboard'])}</div>
    <div id="arm-joints">
      ${joints.map((j) => range('axis-' + j, j, -180, 180, 0.1)).join('')}
      ${range('jaw', 'Gripper', 0, 100)}
    </div>
    <div class="arm-actions">
      <button id="retrieve" class="rig-action">Retrieve</button>
      <button id="release-grip">Open</button><button id="close-grip">Close</button>
    </div>
  </div>
  <div data-pane="Pilot" hidden>
    <div id="seat-choices">${options('Pilot seat', ['Empty', 'Sample pilot', 'Load GLB'])}</div>
    <input id="pilot-file" hidden type="file" accept=".glb,model/gltf-binary"/>
    <div id="crew-status" role="status"></div>
    <div id="pilot-fit" hidden>
      ${range('pilot-size', 'Scale', 10, 250)}
      ${range('pilot-turn', 'Turn', -180, 180)}
      ${range('pilot-height', 'Height', -65, 65)}
      ${range('pilot-depth', 'Fore / aft', -65, 65)}
      ${range('pilot-side', 'Lateral', -45, 45)}
    </div>
    ${toggle('dome', 'Dome glass')}
    <p class="rig-help">Use a seated GLB facing +Z. Files stay in your browser. Pilots are for preview only.</p>
  </div>
  <button id="rig-reset">Reset rig</button>
`

function lighting(object) {
  const flood = new Map(),
    instruments = new Map()
  let dome, group
  object.traverse((o) => {
    if (o.userData.emitters) group = o
    const m = o.material
    if (!m) return
    if (m.name === 'Acrylic pressure dome') dome = o
    const target = m.name.startsWith('Flood |')
      ? flood
      : /^(Indicator|Multi-function display)/.test(m.name)
        ? instruments
        : null
    if (target) target.set(m, { color: m.color.clone(), power: m.emissiveIntensity })
  })
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const ctx = canvas.getContext('2d'),
    glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48)
  glow.addColorStop(0, 'rgba(242,255,255,1)')
  glow.addColorStop(0.18, 'rgba(148,235,255,0.8)')
  glow.addColorStop(0.43, 'rgba(68,204,255,0.20)')
  glow.addColorStop(1, 'rgba(60,194,255,0)')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, 96, 96)
  const material = new SpriteMaterial({
    map: new CanvasTexture(canvas),
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const lights = group.userData.emitters.map(([x, y, z, diameter]) => {
    const light = new Sprite(material)
    light.position.set(x - 0.035, y, z)
    light.scale.setScalar(0.77 * diameter)
    group.add(light)
    return light
  })
  const off = new Color(0x213945)
  return (id, on) => {
    if (id === 'dome') {
      dome.visible = on
      return
    }
    if (id === 'lamps') for (const light of lights) light.visible = on
    for (const [m, base] of id === 'lamps' ? flood : instruments) {
      m.color.copy(on ? base.color : off)
      m.emissiveIntensity = on ? base.power : 0
    }
  }
}

export function attachRig({ object, animations, renderer, signal, setView, request, free, onInteract }) {
  const rig = createRig(object, animations)
  const { node, state } = rig
  const power = lighting(object)
  const seat = node('Pilot_Seat')
  const crew = pilotSeat({ seat, renderer, free, signal, request })
  const panel = $('#rig-panel'),
    views = $('#rig-views')
  panel.innerHTML = panelHtml
  views.innerHTML = options('Viewpoint', ['Hull', 'Aft', 'Cabin', 'POV'])
  const buttons = (id) => [...$(id).querySelectorAll('button[data-value]')]
  function select(id, value) {
    for (const b of buttons(id)) mark(b, b.dataset.value === value)
  }
  function choose(id, handler) {
    for (const b of buttons(id)) b.onclick = () => handler(b.dataset.value)
  }
  const tip = $('#tip')
  const regularTip = tip.innerHTML
  const eye = node('Pilot_View')
  const cameras = {
    Hull: {},
    Aft: { normal: new Vector3(1, 0.21, 0.25), center: new Vector3(0.42, 0, 0), scale: 0.82 },
    Cabin: {
      normal: new Vector3(-1, 0.15, 0.38),
      center: seat.getWorldPosition(new Vector3()).add(new Vector3(-0.12, 0.26, 0)),
      scale: 0.37,
    },
    POV: {
      eye: eye.getWorldPosition(new Vector3()),
      normal: eye.getWorldDirection(new Vector3()).negate().setY(0.84),
      fov: 101,
    },
  }
  function aim(view) {
    select('#rig-views', view)
    crew.show(view !== 'POV')
    tip.classList.toggle('over-cabin', view === 'Cabin' || view === 'POV')
    if (view === 'POV') tip.textContent = 'Drag to look around · Zoom to inspect'
    else tip.innerHTML = regularTip
    onInteract()
    setView(cameras[view])
  }
  choose('#rig-views', aim)
  select('#rig-views', 'Hull')
  const viewLabels = ['Exterior view', 'Aft propeller view', 'Cockpit close-up', 'Pilot point of view']
  buttons('#rig-views').forEach((b, i) => {
    b.title = viewLabels[i]
  })
  buttons('#rig-tabs').forEach((b, i) => b.prepend(icon([Gauge, Grab, UserRound, Info][i], 15)))
  function tab(name) {
    select('#rig-tabs', name)
    for (const pane of panel.querySelectorAll('[data-pane]')) pane.hidden = pane.dataset.pane !== name
    $('#stats').hidden = $('#desc').hidden = name !== 'Details'
    $('#rig-reset').hidden = name === 'Details'
  }
  choose('#rig-tabs', tab)
  tab('Drive')
  function slider(id, value, text) {
    const input = $(id)
    input.value = value
    input.nextElementSibling.textContent = text
    input.setAttribute('aria-valuetext', text)
  }
  function throttle(speed) {
    state.speed = speed
    select('#rig-speed', speed < 0 ? 'Reverse' : speed > 0 ? 'Cruise' : 'Stop')
    slider('#throttle', speed, speed + '%')
    $('#rpm').textContent =
      !speed || !state.enabled.size
        ? 'Stopped'
        : (speed < 0 ? 'Reverse' : 'Forward') + ' · ' + state.enabled.size + ' active'
    request()
  }
  choose('#rig-speed', (mode) => throttle({ Reverse: -45, Stop: 0, Cruise: 50 }[mode]))
  $('#throttle').oninput = (e) => throttle(+e.target.value)
  for (const b of panel.querySelectorAll('[data-motor]')) {
    const drive = b.dataset.motor
    mark(b, true)
    b.onclick = () => {
      if (state.enabled.has(drive)) state.enabled.delete(drive)
      else state.enabled.add(drive)
      mark(b, state.enabled.has(drive))
      throttle(state.speed)
    }
  }
  function toggleSystem(id, active) {
    $('#' + id).setAttribute('aria-checked', active)
    if (id === 'hatch') state.open = active
    else {
      power(id, active)
      if (id === 'dome') renderer.shadowMap.needsUpdate = true
    }
    request()
  }
  const systems = { hatch: DoorOpen, lamps: Lightbulb, instruments: PanelsTopLeft, dome: Eye }
  for (const [id, glyph] of Object.entries(systems)) {
    const button = $('#' + id)
    button.prepend(icon(glyph, 17))
    button.onclick = () => toggleSystem(id, button.getAttribute('aria-checked') !== 'true')
  }
  let side = 'Port'
  const arm = () => state.arms[side]
  $('#retrieve').prepend(icon(Play, 15))
  function updateArm() {
    const busy = arm().retrieve !== null
    for (const joint of joints) {
      const angle = MathUtils.radToDeg(rig.angle(side, joint))
      slider('#axis-' + joint, angle, Math.round(angle) + '°')
    }
    slider('#jaw', arm().target * 100, Math.round(arm().target * 100) + '%')
    for (const el of panel.querySelectorAll('#arm-joints input,.arm-actions button')) el.disabled = busy
    $('#retrieve').lastChild.textContent = busy ? 'Retrieving…' : 'Retrieve'
  }
  function switchArm(value) {
    side = value
    select('#arm-side', side)
    for (const joint of joints) {
      const input = $('#axis-' + joint),
        { min, max } = rig.limits(side, joint)
      input.min = MathUtils.radToDeg(min)
      input.max = MathUtils.radToDeg(max)
      input.oninput = () => {
        rig.setJoint(side, joint, MathUtils.degToRad(+input.value))
        renderer.shadowMap.needsUpdate = true
        slider('#axis-' + joint, +input.value, Math.round(input.value) + '°')
        request()
      }
    }
    updateArm()
  }
  choose('#arm-side', switchArm)
  function grip(value) {
    arm().target = value
    updateArm()
    request()
  }
  $('#jaw').oninput = (e) => grip(+e.target.value / 100)
  $('#release-grip').onclick = () => grip(1)
  $('#close-grip').onclick = () => grip(0)
  $('#retrieve').onclick = () => {
    rig.retrieve(side)
    updateArm()
    request()
  }
  const picker = $('#pilot-file')
  const status = $('#crew-status')
  const fields = ['size', 'turn', 'height', 'depth', 'side']
  function align(reset = false) {
    const values = {}
    for (const name of fields) {
      const id = '#pilot-' + name
      const value = reset ? (name === 'size' ? 100 : 0) : +$(id).value
      slider(id, value, value + (name === 'turn' ? '°' : name === 'size' ? '%' : ' cm'))
      values[name] = value
    }
    crew.adjust(values)
  }
  for (const input of panel.querySelectorAll('#pilot-fit input')) input.oninput = () => align()
  buttons('#seat-choices')[2].prepend(icon(Upload, 15))
  let ticket = 0
  function empty() {
    ticket++
    crew.clear()
    status.textContent = 'The pilot seat is empty. Try the sample or choose your own GLB.'
    $('#pilot-fit').hidden = true
    select('#seat-choices', 'Empty')
  }
  async function board(file) {
    const action = ++ticket
    status.textContent = 'Fitting pilot…'
    try {
      if (!(await crew.load(file)) || signal.aborted || action !== ticket) return
      align(true)
      select('#seat-choices', file ? 'Load GLB' : 'Sample pilot')
      $('#pilot-fit').hidden = !file
      status.textContent = file
        ? file.name
        : 'Sample pilot seated. Choose POV to look out from the seat.'
      aim('Cabin')
    } catch {
      if (!signal.aborted && action === ticket)
        status.textContent = 'Could not load pilot. Select a self-contained GLB 2.0 up to 100 MB.'
    }
  }
  picker.onchange = () => {
    const file = picker.files[0]
    picker.value = ''
    if (file) board(file)
  }
  choose('#seat-choices', (mode) => {
    if (mode === 'Empty') empty()
    else if (mode === 'Load GLB') picker.click()
    else board()
  })
  $('#rig-reset').prepend(icon(RotateCcw, 14))
  function reset() {
    rig.reset()
    for (const b of panel.querySelectorAll('[data-motor]')) mark(b, true)
    for (const id in systems) toggleSystem(id, id !== 'hatch')
    throttle(0)
    switchArm('Port')
    empty()
    renderer.shadowMap.needsUpdate = true
  }
  $('#rig-reset').onclick = () => {
    reset()
    aim('Hull')
  }
  reset()
  return {
    advance(dt) {
      const tracking = arm().retrieve !== null
      const moving = rig.advance(dt)
      if (tracking) updateArm()
      if (moving) renderer.shadowMap.needsUpdate = true
      return moving
    },
    dispose() {
      ticket++
      crew.dispose()
      tip.classList.remove('over-cabin')
      tip.innerHTML = regularTip
      panel.replaceChildren()
      views.replaceChildren()
      $('#desc').hidden = $('#stats').hidden = false
    },
  }
}
