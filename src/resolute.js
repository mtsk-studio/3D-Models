import { Vector3 } from 'three'
import { ChevronLeft, ChevronRight, RotateCcw, Pause, Play, Camera } from 'lucide'
import { $, icon, mark, options, toggle, range } from './rig-ui.js'
import { bindTaps } from './rig-taps.js'
import { groups, shipMotion, walkDeck } from './resolute-motion.js'
import './resolute.css'

const tabs = ['Helm', 'Guns', 'Deck', 'Details']
const ui = `
<div id="rig-tabs">${options('Ship controls', tabs)}</div>
<div id="ship-controls">
 <div class="ship-tools"><button id="ship-pause"></button><button id="rig-reset">Reset rig</button></div>
 <div id="ship-helm">
  <div class="rig-top"><b>Propellers</b><span id="helm-state"></span></div>
  <div id="rig-speed">${options('Propeller direction', ['Reverse', 'Stop', 'Forward'])}</div>
  ${range('power', 'Speed', 10, 200, 5)}
  ${range('helm', 'Rudder', -32, 32)}
  ${toggle('Steer', 'Auto steering')}
  ${toggle('Scan', 'Radar sweep')}
  ${toggle('Ensign', 'Flags')}
 </div>
 <div id="ship-guns">
  <div class="rig-top"><b>Battery</b><span id="gun-count"></span></div>
  <div id="ship-bank">${options('Battery', Object.keys(groups))}</div>
  ${range('turn', 'Traverse', -88, 88)}
  ${range('lift', 'Elevation', 0, 23)}
  ${toggle('Traverse', 'Auto traverse')}
  ${toggle('Elevate', 'Auto elevation')}
  <button id="salvo"></button>
 </div>
 <div id="ship-deck">
  <div class="rig-top"><b>Sea Falcon</b><button data-aim="fighter">View aircraft</button></div>
  ${toggle('Fighter_engine', 'Aircraft propeller')}
  ${toggle('Flight_check', 'Flight check')}
  ${range('roll', 'Ailerons', -18, 18)}
  ${range('tail', 'Tail rudder', -22, 22)}
  <div class="rig-top crane-label"><b>Stern crane</b><button data-aim="crane">View crane</button></div>
  ${toggle('Hoist', 'Crane sweep')}
  ${range('crane', 'Slew', -53, 53)}
 </div>
 <p class="rig-help" id="ship-hint"></p>
</div>`
const vec = (...xyz) => new Vector3(...xyz)
function viewpoints(rooms) {
  const views = new Map()
  function orbit(id, label, center, normal, distance, lens = 37) {
    views.set(id, { label, center: vec(...center), normal: vec(...normal), distance, lens })
  }
  function inside(id, label, at, normal, room = false) {
    views.set(id, { label, eye: vec(...at), normal: vec(...normal), fov: 85, room })
  }
  views.set('full', { label: 'Full ship' })
  inside('bridge', 'Bridge', [25.35, 28.52, 0], [-1, 0.13, 0])
  orbit('stern', 'Propellers', [-122, -5.8, 0], [-1, -0.32, 0.58], 44, 41)
  orbit('radar', 'Radar masts', [9, 39, 0], [0.47, 0.22, 1], 78)
  orbit('Main', 'Main battery', [67, 14, 0], [0.95, 0.52, 1], 102)
  orbit('Secondary', 'Secondary guns', [0, 11, 14], [0.25, 0.34, 1], 92)
  orbit('AA', 'Deck guns', [85, 10, 11], [0.33, 0.28, 1], 21)
  orbit('fighter', 'Sea Falcon', [-108, 12.8, -6.63], [-0.95, 0.57, -1], 26, 41)
  orbit('crane', 'Stern crane', [-120, 15, 0], [-0.65, 0.38, -1], 54)
  orbit('plan', 'Lower deck', [0, 4, 0], [0, 1, 0.015], 183)
  inside('hall', 'Passageway', [-57, 3.8, 0], [-1, 0.04, 0], true)
  rooms.forEach(({ name, x, s }, i) => {
    const title = name === 'C I C' ? 'CIC' : name.toLowerCase().replace(/^./, (c) => c.toUpperCase())
    inside(
      'room' + i,
      title + ' · ' + (s < 0 ? 'P' : 'S') + (Math.floor(i / 2) + 1),
      [x, 3.78, 3.4 * s],
      [0, 0.09, -s],
      true,
    )
  })
  return views
}
function pick(container, value) {
  for (const b of $(container).querySelectorAll('button')) mark(b, b.dataset.value === value)
}
export function attachRig(context) {
  const { object, animations, setView, onInteract, request, signal, camera, renderer } = context
  const motion = shipMotion(object, animations, matchMedia('(prefers-reduced-motion: reduce)').matches)
  const { state, active, play, manual } = motion
  const ship = object.getObjectByName('Resolute'),
    interior = object.getObjectByName('Interiors')
  const { rooms, obstacles } = interior.userData
  const views = viewpoints(rooms)
  const panel = $('#rig-panel'),
    bar = $('#rig-views')
  const veteran = !!object.getObjectByName('Veteran')
  panel.innerHTML =
    `<div id="ship-edition"><strong>${veteran ? 'War-worn' : 'Commissioned'}</strong><a href="#/${veteran ? 'resolute' : 'resolute-veteran'}">View ${veteran ? 'commissioned' : 'Veteran'} edition →</a></div>` +
    ui
  bar.innerHTML = `<div class="ship-views">
  <button aria-label="Previous ship view"></button>
  <label><select aria-label="Ship viewpoint"></select></label>
  <button aria-label="Next ship view"></button>
 </div><div id="ship-walk" hidden></div>`
  const picker = bar.querySelector('select')
  const tips = [...document.querySelectorAll('#tip span')]
  const standardTips = tips.map((t) => t.textContent)
  function explain(view) {
    tips.forEach((tip, i) => {
      tip.textContent = view?.room
        ? 'Drag to look · Walk with ' + (i ? 'the arrows' : 'WASD')
        : view?.eye
          ? 'Drag to look · ' + (i ? 'Pinch' : 'Scroll') + ' to zoom'
          : standardTips[i]
    })
  }
  function choose(id) {
    const guns = Object.hasOwn(groups, id)
    if (guns) bank = id
    changeTab(guns ? 'Guns' : ['fighter', 'crane'].includes(id) ? 'Deck' : 'Helm', false)
    aim(id)
    sync()
  }
  picker.parentElement.prepend(icon(Camera, 15))
  for (const [id, v] of views) picker.add(new Option(v.label, id))
  bar.querySelectorAll('.ship-views button').forEach((b, i) => {
    b.append(icon(i ? ChevronRight : ChevronLeft))
    b.onclick = () =>
      choose(picker.options[(picker.selectedIndex + (i ? 1 : -1) + picker.length) % picker.length].value)
  })
  picker.onchange = () => {
    choose(picker.value)
    if (spot) renderer.domElement.focus({ preventScroll: true })
  }
  let tab = 'Helm',
    bank = 'Main',
    spot = null
  const keySet = new Set()
  function aim(id) {
    onInteract()
    keySet.clear()
    const view = views.get(id)
    explain(view)
    picker.value = id
    spot = view.room ? view.eye.clone() : null
    const lower = view.room || id === 'plan'
    for (const node of ship.children) node.visible = node === interior || !lower
    for (const node of interior.children) {
      node.visible =
        node.name === 'Bridge_Interior'
          ? !lower
          : !!lower && !(id === 'plan' && node.name === 'Overhead_Panels')
    }
    $('#ship-walk').hidden = !spot
    $('#tip').classList.toggle('over-model', id !== 'full')
    renderer.shadowMap.needsUpdate = true
    if (id === 'plan') {
      const canvas = renderer.domElement
      setView({ ...view, distance: Math.max(183, (205 * canvas.clientHeight) / canvas.clientWidth) })
    } else setView(spot ? { ...view, eye: spot } : view)
    help()
  }
  function help() {
    $('#ship-hint').textContent = spot
      ? 'Drag to look around. Use WASD or the arrows above to walk. P is port and S is starboard.'
      : picker.value === 'bridge'
        ? 'Drag to look around the bridge. Turn the rudder to move the wheel.'
        : tab === 'Helm'
          ? 'Choose a ship view above to see the bridge, propellers and rooms. Tap a moving part to operate it.'
          : tab === 'Guns'
            ? 'Angles are relative to the resting position. Select a battery to adjust its guns together.'
            : 'Drag a slider to take over from the flight check or crane sweep.'
  }
  function changeTab(name, focus = true) {
    tab = name
    pick('#rig-tabs', tab)
    $('#ship-controls').hidden = tab === 'Details'
    $('#stats').hidden = $('#desc').hidden = tab !== 'Details'
    for (const id of tabs.slice(0, 3)) $('#ship-' + id.toLowerCase()).hidden = id !== tab
    if (focus && tab !== 'Details') aim(tab === 'Guns' ? bank : tab === 'Deck' ? 'fighter' : 'full')
    help()
  }
  const switches = [
    'Steer',
    'Scan',
    'Ensign',
    'Fighter_engine',
    'Flight_check',
    'Hoist',
    'Traverse',
    'Elevate',
  ]
  const key = (id) => (id === 'Traverse' || id === 'Elevate' ? id + bank : id)
  const sliders = ['power', 'helm', 'turn', 'lift', 'roll', 'tail', 'crane']
  const override = {
    helm: 'Steer',
    turn: 'Traverse',
    lift: 'Elevate',
    roll: 'Flight_check',
    tail: 'Flight_check',
    crane: 'Hoist',
  }
  function sync() {
    const mode = active.has('Underway') ? (state.speed > 0 ? 'Forward' : 'Reverse') : 'Stop'
    pick('#rig-speed', mode)
    pick('#ship-bank', bank)
    $('#helm-state').textContent = mode === 'Stop' ? 'Stopped' : mode
    const group = groups[bank]
    $('#turn').min = -group.angle
    $('#turn').max = group.angle
    const count = motion.joints.filter((j) => j.role === group.role).length
    $('#gun-count').textContent = count + ' mounts'
    $('#salvo').textContent = active.has(group.recoil)
      ? 'Replay recoil'
      : 'Fire ' + (bank === 'AA' ? bank : bank.toLowerCase()) + ' salvo'
    for (const id of switches) $('#' + id).setAttribute('aria-checked', String(active.has(key(id))))
    for (const id of sliders) {
      const value =
        id === 'power'
          ? Math.abs(state.speed)
          : id === 'turn' || id === 'lift'
            ? state[bank][id]
            : state[id]
      const input = $('#' + id),
        text = active.has(key(override[id])) ? 'Auto' : value + (id === 'power' ? '%' : '°')
      input.value = value
      input.nextElementSibling.textContent = text
      input.setAttribute('aria-valuetext', text)
    }
    const pause = $('#ship-pause')
    pause.replaceChildren(icon(state.paused ? Play : Pause, 14), state.paused ? 'Resume' : 'Pause all')
    pause.disabled = !active.size
    request()
  }
  function operate(id) {
    const name = key(id)
    const enabled = !active.has(name)
    play(name, enabled)
    // When leaving an automatic mode, return to the manual values displayed by its sliders.
    if (!enabled)
      for (const [field, auto] of Object.entries(override))
        if (auto === id) {
          const local = id === 'Traverse' || id === 'Elevate'
          manual(field, local ? state[bank][field] : state[field], local ? bank : null)
        }
    sync()
  }
  for (const id of switches) $('#' + id).onclick = () => operate(id)
  for (const id of sliders)
    $('#' + id).oninput = (e) => {
      const value = Number(e.target.value)
      if (id === 'power') state.speed = Math.sign(state.speed) * value
      else manual(id, value, id === 'turn' || id === 'lift' ? bank : null)
      sync()
    }
  for (const b of panel.querySelectorAll('#rig-tabs button'))
    b.onclick = () => changeTab(b.dataset.value)
  for (const b of panel.querySelectorAll('[data-aim]')) b.onclick = () => aim(b.dataset.aim)
  for (const b of panel.querySelectorAll('#ship-bank button'))
    b.onclick = () => {
      bank = b.dataset.value
      aim(bank)
      sync()
    }
  for (const b of panel.querySelectorAll('#rig-speed button'))
    b.onclick = () => {
      const value = b.dataset.value
      if (value !== 'Stop') state.speed = (value === 'Reverse' ? -1 : 1) * Math.abs(state.speed)
      play('Underway', value !== 'Stop')
      sync()
    }
  $('#salvo').onclick = () => {
    play(groups[bank].recoil)
    sync()
  }
  $('#ship-pause').onclick = () => {
    state.paused = !state.paused
    sync()
  }
  $('#rig-reset').prepend(icon(RotateCcw, 14))
  $('#rig-reset').onclick = () => {
    motion.reset()
    bank = 'Main'
    changeTab('Helm')
    sync()
  }
  bindTaps(context, (id) => {
    if (Object.hasOwn(groups, id)) {
      bank = id
      changeTab('Guns', false)
      play(groups[bank].recoil)
      sync()
    } else {
      changeTab(['Flight_check', 'Fighter_engine', 'Hoist'].includes(id) ? 'Deck' : 'Helm', false)
      operate(id)
    }
  })
  const step = (x, z) => {
    if (!spot) return
    const f = camera.getWorldDirection(vec()).setY(0).normalize()
    walkDeck(spot, f.x * z - f.z * x, f.z * z + f.x * x, obstacles)
    request()
  }
  const directions = {
    w: [0, 1, '↑', 'forward'],
    s: [0, -1, '↓', 'back'],
    a: [-1, 0, '←', 'left'],
    d: [1, 0, '→', 'right'],
  }
  for (const code of 'awsd') {
    const [x, z, label, name] = directions[code],
      b = document.createElement('button')
    b.textContent = label
    b.setAttribute('aria-label', 'Walk ' + name)
    b.onclick = () => step(x * 0.65, z * 0.65)
    $('#ship-walk').append(b)
  }
  window.addEventListener(
    'keydown',
    (e) => {
      const k = e.key.toLowerCase()
      if (
        !spot ||
        !directions[k] ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        e.target.matches('input,select,textarea')
      )
        return
      e.preventDefault()
      if (!keySet.has(k)) {
        keySet.add(k)
        const [x, z] = directions[k]
        step(0.09 * x, 0.09 * z)
      }
    },
    { signal },
  )
  window.addEventListener('keyup', (e) => keySet.delete(e.key.toLowerCase()), { signal })
  window.addEventListener('blur', () => keySet.clear(), { signal })
  changeTab('Helm')
  sync()
  return {
    advance(dt) {
      const before = active.size
      const running = motion.advance(dt)
      if (before !== active.size) sync()
      if (spot && keySet.size) {
        for (const k of keySet) {
          const [x, z] = directions[k]
          step(dt * x * 4, dt * z * 4)
        }
      }
      return (running && !spot && picker.value !== 'plan') || keySet.size > 0
    },
    dispose() {
      explain(null)
      panel.replaceChildren()
      bar.replaceChildren()
      $('#tip').classList.remove('over-model')
      $('#desc').hidden = $('#stats').hidden = false
    },
  }
}
attachRig.assets = ({ scene }) => {
  const selected = new Map()
  scene.traverse((node) => {
    const role = node.userData.joint?.role
    let id = {
      battery: 'Main',
      secondary: 'Secondary',
      aa: 'AA',
      crane: 'Hoist',
      flaps: 'Flight_check',
      flightTail: 'Flight_check',
      cloth: 'Ensign',
      helm: 'Steer',
      wheel: 'Steer',
    }[role]
    if (role === 'spin')
      id = node.name.startsWith('Radar')
        ? 'Scan'
        : node.name === 'Fighter_Prop'
          ? 'Fighter_engine'
          : 'Underway'
    if (node.name === 'Sea_Falcon') id = 'Flight_check'
    if (id)
      node.traverse((child) => {
        if (child.isMesh) selected.set(child, id)
      })
  })
  return { selected }
}
