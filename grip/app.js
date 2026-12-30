import * as T from 'three'
import { continuation } from './perspective.js'
import { initMaps, tones } from './surface.js'
import { actions } from './motions.js'
import { digits, rest, disposeArm } from './rig.js'
import { studio } from './render.js'
import { makeProp, dropProp } from './props.js'
import { applyFrame, buildArms, download, exportModel, lead, mirror } from './output.js'
const $ = (id) => document.getElementById(id),
  on = (id, f) => ($(id).onclick = f),
  press = (button, active) => button.setAttribute('aria-pressed', String(!!active))
const embedded = document.body.classList.contains('embedded')
function tellGallery(message) {
  if (embedded) window.parent.postMessage('grip:' + message, location.origin)
}
if (embedded) {
  $('backToGallery').hidden = false
  on('backToGallery', () => tellGallery('exit'))
}
const icons = {
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17v.2',
  reset: 'M3 5v6h6M3.5 11A8.6 8.6 0 1 1 5 17',
  down: 'M5 13v6h14v-6M12 3v11m-4-4 4 4 4-4',
  bones: 'M5 10a3 3 0 1 1 0-6 3 3 0 1 1 5 0l8 9a3 3 0 1 1 1 6 3 3 0 1 1-5 1L5 10Z',
  wire: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M3 17l18-10m0 10L3 7',
  bg: 'M12 3a9 9 0 0 0 0 18 9 9 0 0 0 0-18ZM12 3v18m3-16v14m3-12v10',
  fit: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M9 12h6M12 9v6',
  film: 'M4 6h16v14H4zM4 10h16M8 6l-2 4m8-4-2 4m7-4-2 4M10 13l4 2-4 2z',
  chev: 'm6 9 6 6 6-6',
  back: 'm17 5-10 7 10 7ZM5 5v14',
  next: 'M7 5l10 7-10 7ZM19 5v14',
  play: 'M6 3v18l14-9z',
  pause: 'M5 4h4v16H5zM15 4h4v16h-4z',
  cube: 'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
  repeat: 'M17 3l4 4-4 4M3 12v-2q0-3 3-3h15M7 21l-4-4 4-4m14-1v2q0 3-3 3H3',
  sliders:
    'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  hand: 'M7 13V5a1.7 1.7 0 0 1 3.4 0v5-7a1.7 1.7 0 0 1 3.4 0v7-5a1.7 1.7 0 0 1 3.4 0v6-3a1.7 1.7 0 0 1 3.4 0v6a7.7 7.7 0 0 1-14 5l-4-7q.3-3.3 4.4 1Z',
  swap: 'M3 8h17l-4-4m5 12H4l4 4',
  x: 'M6 6l12 12M6 18 18 6',
}
const icon = (key) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + icons[key] + '"/></svg>'
document.querySelectorAll('[data-icon]').forEach((el) => {
  el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon))
  if (el.title) el.setAttribute('aria-label', el.title)
})
function handIcon(k) {
  let col = ['#dba788', '#2688ac', '#ac6935', '#3d4747'][k]
  return (
    '<svg viewBox="0 0 24 25" style="fill:' +
    col +
    ';stroke:#14262169;stroke-width:.8"><path d="' +
    icons.hand +
    '"/>' +
    (k ? '<path d="M8 20h11v4H8z" />' : '') +
    (k > 1
      ? '<path stroke="#262b27" stroke-width="2" d="M8 10v1m4-2v1m3.5-.7v1m3.6.2v1M12 15h4"/><path stroke="#ffdcb5" d="M11 22h4"/>'
      : '') +
    '</svg>'
  )
}
const base = { sex: 'male', tone: 0, glove: 0, sleeve: 1, accessory: 1, side: 'both', lead: 1, lod: 2 }
const glabels = ['Bare', 'Medical', 'Work', 'Tactical'],
  sw = ['Porcelain', 'Warm', 'Tan', 'Bronze', 'Umber', 'Deep']
let cfg = { ...base },
  action = actions[0],
  arms = [],
  prop = null,
  helpers = [],
  wire = false,
  bones = false,
  mode = 'studio',
  playing = true,
  loop = true,
  t = 0,
  hasProp = true,
  editing = false,
  pose = {},
  which = 1
const { camera, scene, renderer, controls, resize } = studio($('studio'))
let dirty = true
const active = () => {
  dirty = true
}
const moments = {
  relax: [0.25, 0.5, 0.75],
  spread: [0.28, 0.54, 0.72],
  fist: [0.215, 0.32, 0.452, 0.59, 0.766],
  pinch: [0.18, 0.36, 0.59, 0.82],
  point: [0.24, 0.59],
  wave: [0.316, 0.469, 0.622, 0.768],
  walk: [0.25, 0.5, 0.75],
  run: [0.25, 0.5, 0.75],
  pickup: [0.167, 0.267, 0.45, 0.62, 0.75, 0.85],
  lever: [0.23, 0.41, 0.54, 0.742],
  torch: [0.23, 0.66],
  button: [0.394, 0.455, 0.58, 0.66],
  drink: [0.167, 0.27, 0.505, 0.557, 0.749],
  key: [0.24, 0.45, 0.57, 0.78],
  climb: [0.125, 0.245, 0.465, 0.625, 0.745, 0.965],
  phone: [0.205, 0.353, 0.441, 0.627, 0.792, 0.875],
  carry: [0.233, 0.406, 0.59, 0.751],
  drive: [0.204, 0.538, 0.695, 0.925],
  type: [
    0.195, 0.405, 0.682, 0.915, 1.15, 1.404, 1.622, 1.87, 2.22, 2.418, 2.65, 2.89, 3.104, 3.41, 3.705,
    3.95, 4.222, 4.53,
  ].map((t) => t / 4.86),
  hammer: [0.184, 0.335, 0.623, 0.781],
}
let focusPart = '',
  inspectSide = 1
const cursor = new T.Vector3(),
  focusAt = new T.Vector3()
function follow() {
  if (!focusPart || !arms.length) return
  let arm = arms.find((a) => a.side === inspectSide) || arms[0]
  const ids = focusPart === 'thumb' ? [4, 5, 18] : focusPart === 'index' ? [7, 8, 19] : [2, 4, 6, 12, 15]
  focusAt.set(0, 0, 0)
  for (let i of ids) focusAt.add(arm.bones[i].getWorldPosition(cursor))
  focusAt.divideScalar(ids.length)
  camera.position.add(focusAt).sub(controls.target)
  controls.target.copy(focusAt)
}
function inspect(part, side = inspectSide) {
  focusPart = part
  inspectSide = side
  $('inspector').hidden = !part
  press($('focus'), !!part)
  $('handSwap').hidden = cfg.side !== 'both'
  for (let btn of $('inspector').querySelectorAll('[data-focus]')) press(btn, btn.dataset.focus === part)
  $('handSwap').textContent = inspectSide === 1 ? 'Right ⇄' : 'Left ⇄'
  if (!part) {
    reframe(mode)
    return
  }
  follow()
  let dir = new T.Vector3(-0.87 * inspectSide, 0.45, 0.63)
  if (part === 'palm') dir.set(0.04, 1, 0.4)
  if (action.key === 'carry') dir.set(0.34 * inspectSide, 0.46, 1)
  if (action.key === 'type') dir.set(-0.41 * inspectSide, 0.51, -0.86)
  if (action.key === 'phone') dir.set(-0.065 * inspectSide, 0.6, 1)
  let d = (part === 'palm' ? 0.422 : 0.226) / Math.min(1, camera.aspect)
  camera.position.copy(controls.target).addScaledVector(dir.normalize(), d)
  camera.fov = 34
  camera.updateProjectionMatrix()
  document.querySelector('.hint').hidden = true
  document.querySelector('.meta').hidden = true
  controls.update()
  active()
}
function stamp() {
  const m = moments[action.key]
  $('ticks').innerHTML = editing ? '' : m.map((x) => '<i style="left:' + 100 * x + '%"></i>').join('')
  $('clipBtn').setAttribute('aria-label', 'Motion library, ' + (editing ? 'Custom pose' : action.label))
}
on('focus', () => inspect(focusPart ? '' : 'palm', lead(cfg)))
on('handSwap', () => inspect(focusPart, -inspectSide))
on('unfocus', () => inspect(''))
for (let b of document.querySelectorAll('[data-focus]')) b.onclick = () => inspect(b.dataset.focus)
on('full', () => {
  let enabled = document.body.classList.toggle('cinema')
  press($('full'), enabled)
  $('full').title = enabled ? 'Show settings' : 'Hide settings'
})
function library(open) {
  $('motions').hidden = !open
  $('clipBtn').setAttribute('aria-expanded', String(open))
  if (!open) return
  $('find').value = ''
  results()
  $('find').focus({ preventScroll: true })
  $('results').scrollTop = 0
  const selected = $('results').querySelector('[aria-pressed=true]')
  if (selected) $('results').scrollTop = Math.max(0, selected.offsetTop - $('results').offsetTop - 72)
}
function results() {
  const needle = $('find').value.toLowerCase().trim()
  $('results').replaceChildren()
  for (let group of ['Basics', 'Locomotion', 'Objects', 'Two hands']) {
    let matches = actions.filter(
      (a) =>
        a.group === group && [a.key, a.label, a.group, a.prop].join(' ').toLowerCase().includes(needle),
    )
    if (!matches.length) continue
    const header = document.createElement('p')
    header.textContent = group
    $('results').append(header)
    for (let a of matches) {
      let item = document.createElement('button')
      item.innerHTML = '<span>' + String(actions.indexOf(a) + 1).padStart(2, '0') + '</span>' + a.label
      item.dataset.motion = a.key
      press(item, !editing && a.key === action.key)
      item.onclick = () => {
        library(false)
        choose(a.key)
        item.blur()
      }
      $('results').append(item)
    }
  }
  if (!$('results').children.length) $('results').innerHTML = '<p>No motion found</p>'
}
$('find').oninput = results
$('find').onkeydown = (e) => {
  if (e.key === 'Enter') $('results').querySelector('button')?.click()
}
on('clipBtn', () => library($('motions').hidden))
on('closeLibrary', () => library(false))
document.addEventListener('pointerdown', (e) => {
  if (!$('motions').hidden && !e.target.closest('#motions,#clipBtn')) library(false)
})
function nudge(n) {
  if (editing) setEdit(false)
  play(false)
  const frames = Math.round(action.seconds * 60)
  t = Math.min(1, Math.max(0, (Math.round(t * frames) + n) / frames))
  drawPose()
}
on('prevframe', () => nudge(-1))
on('nextframe', () => nudge(1))
window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    if (!$('motions').hidden) library(false)
    else if (focusPart) inspect('')
    else if (document.body.classList.contains('cinema')) $('full').click()
    else tellGallery('exit')
  }
  if (
    e.target.matches('input,select') ||
    document.querySelector('dialog[open]') ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return
  if (e.key === ',' || e.key === '.') nudge(e.key === ',' ? -1 : 1)
  if (e.key.toLowerCase() === 'm') library($('motions').hidden)
  if (e.key.toLowerCase() === 'z') $('focus').click()
})

function configure() {
  arms.forEach(disposeArm)
  for (let h of helpers) {
    h.removeFromParent()
    h.dispose()
  }
  arms = buildArms(cfg)
  helpers = arms.map((arm) => {
    scene.add(arm.actor)
    let h = new T.SkeletonHelper(arm.actor)
    h.material.depthTest = false
    h.material.depthWrite = false
    h.material.transparent = true
    h.material.opacity = 0.94
    h.renderOrder = 12
    h.setColors(new T.Color(0x0853e5), new T.Color(0xd4ff54))
    scene.add(h)
    return h
  })
  let tris = 0
  for (let arm of arms)
    arm.actor.traverse((o) => {
      if (o.isMesh) tris += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3
    })
  for (let arm of arms) arm.extension = continuation(arm, cfg)
  $('stats').textContent = 23 * arms.length + ' joints  /  ' + (tris / 1000).toFixed(1) + 'k tris'
  $('triangles').textContent = Math.round(tris).toLocaleString('en-US') + ' triangles'
  for (let key of ['sex', 'side', 'tone', 'glove', 'lod'])
    for (let btn of $(key).children) press(btn, btn.dataset.value === String(cfg[key]))
  for (let key of ['sleeve', 'accessory']) $(key).value = cfg[key]
  $('wristSide').textContent = cfg.side === 'both' ? (cfg.lead === 1 ? 'Left wrist' : 'Right wrist') : ''
  $('lead').hidden = cfg.side !== 'both'
  $('lead').innerHTML = icon('swap') + (cfg.lead === 1 ? 'Right' : 'Left') + ' lead'
  $('toneName').textContent = sw[cfg.tone]
  refreshProp()
  visibility()
  drawPose()
}
function refreshProp() {
  dropProp(prop)
  prop = null
  if (!editing && action.prop) {
    prop = makeProp(action.prop, mirror(action, cfg))
    scene.add(prop)
    prop.visible = hasProp
  }
  scene.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = cfg.lod !== 0
  })
  $('showprop').hidden = !prop
  press($('showprop'), hasProp)
}
function visibility() {
  for (let b of helpers) b.visible = bones
  for (let arm of arms)
    arm.actor.traverse((o) => {
      if (o.isMesh) o.material.wireframe = wire
    })
  for (let [id, val] of [
    ['wire', wire],
    ['bones', bones],
    ['loop', loop],
    ['bg', $('view').classList.contains('dark')],
  ])
    press($(id), val)
  active()
}
function drawPose() {
  applyFrame(arms, prop, action, t, cfg, editing ? pose : null)
  $('now').textContent = (t * action.seconds).toFixed(2)
  $('seek').value = Math.round(t * 1000)
  progress($('seek'))
  follow()
  active()
}
function reframe(view = mode) {
  mode = view
  focusPart = ''
  $('inspector').hidden = true
  press($('focus'), false)
  for (let btn of $('views').children) press(btn, view === btn.dataset.cam)
  let obj = !editing && action.prop,
    dual = cfg.side === 'both',
    center = 0
  document.querySelector('.hint').hidden = view === 'fp'
  document.querySelector('.meta').hidden = view === 'fp'
  let w = dual ? 0.492 : 0.266,
    h = cfg.sex === 'male' ? 0.52 : 0.491,
    depth = 0.017
  if (obj) {
    w = dual ? 0.626 : 0.404
    h = 0.667
    depth = -0.038
    if (action.key === 'climb') {
      h = 0.92
      w = 0.66
      depth = -0.071
    }
    if (['drive', 'type', 'carry'].includes(action.key)) {
      w = 0.632
      h = 0.637
    }
    if (action.key === 'hammer') {
      h = 0.855
      w = 0.7
      depth = -0.04
    }
    if (['torch', 'lever', 'button', 'key', 'drink', 'phone', 'pickup'].includes(action.key) && dual)
      center = -0.018 * lead(cfg)
  }
  if (!editing && ['run', 'walk', 'wave'].includes(action.key)) {
    h = 0.768
    w = dual ? 0.611 : 0.348
  }
  if (!editing && action.key === 'wave') w = dual ? 0.766 : 0.537
  if (!editing && action.key === 'point') {
    h = 0.622
    depth = -0.023
  }
  const d = Math.max(h, w / camera.aspect) / 0.5924
  let dir = new T.Vector3(
    ...(view === 'fp' ? [0, 0.74, 1] : view === 'palm' ? [0.02, -1, 0.32] : [0.075, 1, 0.44]),
  ).normalize()
  if (!editing && action.key === 'climb') dir.set(0, view === 'palm' ? -0.55 : 0.54, 1).normalize()
  if (!editing && action.key === 'phone' && view !== 'palm')
    dir.set(0, view === 'fp' ? 0.57 : 0.89, 1).normalize()
  if (!editing && action.key === 'type')
    dir.set(0.013, view === 'fp' ? 0.77 : 1, view === 'fp' ? 0.66 : 0.35).normalize()
  camera.fov = view === 'fp' ? 52 : 33
  camera.updateProjectionMatrix()
  if (view === 'fp') {
    depth = obj ? -0.094 : -0.072
  }
  if (view === 'palm') dir.x *= -1
  let y = 0
  if (!editing && action.key === 'climb') {
    y = 0.016
    depth = -0.117
  }
  if (!editing && action.key === 'type') {
    depth = -0.086
    y = -0.025
  }
  if (!editing && ['run', 'walk'].includes(action.key) && view === 'fp') {
    dir.set(0, 1, 0.53).normalize()
    depth = -0.07
    y = -0.014
  }
  if (!editing && action.key === 'point' && view === 'fp') y = 0.024
  if (!editing && action.key === 'wave') {
    y = 0.048
    depth = -0.024
    if (view !== 'palm') dir.set(0, view === 'fp' ? 0.26 : 0.38, 1).normalize()
  }
  controls.target.set(center, y, depth)
  let mult = view === 'fp' ? 0.49 : 1
  if (!editing && action.key === 'climb') mult = view === 'fp' ? 0.49 : 0.79
  if (!editing && action.key === 'type') mult = view === 'fp' ? 0.403 : 0.746
  if (!editing && action.key === 'hammer') mult = view === 'fp' ? 0.42 : 0.9
  if (!editing && action.key === 'walk') mult = view === 'fp' ? 0.464 : 1.02
  if (!editing && action.key === 'phone' && view !== 'palm') {
    const fp = view === 'fp'
    controls.target.set(
      lead(cfg) * (dual ? (fp ? 0.02 : 0.002) : -0.013),
      fp ? 0.008 : -0.014,
      fp ? -0.111 : -0.034,
    )
    mult =
      (fp
        ? Math.max(0.325, 0.203 / camera.aspect)
        : Math.max(0.825, (dual ? 0.875 : 0.49) / camera.aspect)) / d
  }
  camera.position.copy(controls.target).addScaledVector(dir, d * mult)
  controls.update()
  active()
}
for (let btn of $('views').children) btn.onclick = () => reframe(btn.dataset.cam)
on('fit', () => reframe())
on('bones', () => {
  bones = !bones
  visibility()
})
on('wire', () => {
  wire = !wire
  visibility()
})
on('bg', () => {
  $('view').classList.toggle('dark')
  visibility()
})
on('showprop', () => {
  hasProp = !hasProp
  prop.visible = hasProp
  press($('showprop'), hasProp)
  active()
})
on('lead', () => {
  cfg.lead = -cfg.lead
  configure()
  reframe()
})
const change = (key, val) => {
  cfg[key] = val
  configure()
  if (['sex', 'side'].includes(key)) reframe()
}
function options(id, choices, values, callback = (v) => change(id, v)) {
  choices.forEach((name, i) => {
    let val = values ? values[i] : i,
      el = document.createElement('button')
    el.dataset.value = val
    el.textContent = name
    if (id === 'tone') {
      el.style.setProperty('--c', ['#f2c5a8', '#ddaa86', '#ba8062', '#9a6349', '#70442f', '#43291f'][i])
      el.title = name
      el.setAttribute('aria-label', name)
      el.textContent = ''
    }
    if (id === 'glove') el.innerHTML = handIcon(i) + name
    el.onclick = () => callback(val)
    $(id).append(el)
  })
}
options('side', ['Left', 'Pair', 'Right'], ['left', 'both', 'right'])
options('sex', ['Male', 'Female'], ['male', 'female'])
options('tone', sw)
options('glove', glabels)
options('lod', ['Low', 'Game', 'High'])
for (let [id, labels] of [
  ['sleeve', ['None', 'Midnight knit', 'Hi-vis canvas', 'Clinical white']],
  ['accessory', ['None', 'Field watch', 'Rescue band']],
]) {
  labels.forEach((name, i) => $(id).add(new Option(name, i)))
  $(id).onchange = () => change(id, +$(id).value)
}
function play(v) {
  playing = v
  $('play').innerHTML = icon(playing ? 'pause' : 'play')
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play')
}
function choose(key, time = 0, go = true) {
  if (editing) setEdit(false)
  action = actions.find((a) => a.key === key) || actions[0]
  t = time
  $('clip').value = action.key
  $('count').textContent =
    'Motion ' + String(actions.indexOf(action) + 1).padStart(2, '0') + ' / ' + actions.length
  $('clipname').textContent = action.label
  $('end').textContent = action.seconds.toFixed(2)
  const zoom = focusPart
  refreshProp()
  drawPose()
  stamp()
  if (zoom) inspect(zoom)
  else reframe()
  play(go)
}
for (let a of actions)
  $('clip').add(new Option(String(actions.indexOf(a) + 1).padStart(2, '0') + '   ' + a.label, a.key))
$('clip').onchange = () => choose($('clip').value)
const skip = (delta) =>
  choose(actions[(actions.indexOf(action) + actions.length + delta) % actions.length].key)
on('next', () => skip(1))
on('previous', () => skip(-1))
on('play', () => {
  if (editing) setEdit(false)
  if (t >= 1) t = 0
  play(!playing)
})
on('loop', () => {
  loop = !loop
  visibility()
})
function progress(el) {
  el.style.setProperty('--value', (100 * (+el.value - +el.min)) / (el.max - el.min) + '%')
}
$('seek').oninput = () => {
  const n = +$('seek').value / 1000
  if (editing) setEdit(false)
  play(false)
  t = n
  drawPose()
}
const unposed = () => ({
  at: [cfg.side === 'both' ? 109 : 0, 0, 0],
  rot: [0, 0, 0],
  f: rest.slice(),
  joints: rest.map((v) => [v, v, v]),
  spread: 0,
  wrist: 0,
  twist: 0,
})
function setEdit(state) {
  if (state === editing) return
  editing = state
  play(false)
  $('design').hidden = state
  $('pose').hidden = !state
  press($('edit'), state)
  press($('looks'), !state)
  $('clipname').textContent = state ? 'Custom pose' : action.label
  $('count').textContent = state
    ? 'Manual'
    : 'Motion ' + String(actions.indexOf(action) + 1).padStart(2, '0') + ' / ' + actions.length
  if (state) {
    which = lead(cfg)
    pose = { 1: unposed(), '-1': unposed() }
    renderSliders()
    $('clip').selectedIndex = -1
  } else $('clip').value = action.key
  document.querySelector('aside').scrollTop = 0
  refreshProp()
  drawPose()
  stamp()
  reframe()
}
on('edit', () => setEdit(true))
on('looks', () => setEdit(false))
options('editorSide', ['Left hand', 'Right hand'], [-1, 1], (v) => {
  which = v
  renderSliders()
})
function slider(parent, name, min, max, val, unit, change) {
  let row = document.createElement('div')
  row.className = 'slide'
  row.innerHTML =
    '<span>' +
    name +
    '</span><input type="range" min="' +
    min +
    '" max="' +
    max +
    '" aria-label="' +
    name +
    '" value="' +
    Math.round(val) +
    '"><output></output>'
  let range = row.querySelector('input')
  function set(v) {
    range.value = Math.round(v)
    progress(range)
    row.querySelector('output').textContent = Math.round(v) + unit
  }
  range.oninput = () => {
    set(+range.value)
    change(+range.value)
    drawPose()
  }
  set(val)
  parent.append(row)
  return { row, set, range }
}
function renderSliders() {
  $('fingers').innerHTML = $('wrist').innerHTML = ''
  for (let b of $('editorSide').children) {
    press(b, +b.dataset.value === which)
    b.disabled = cfg.side !== 'both' && +b.dataset.value !== which
  }
  $('flip').disabled = cfg.side !== 'both'
  let state = pose[which]
  digits.forEach((label, k) => {
    let j = state.joints[k],
      child = []
    let master = slider($('fingers'), label, 0, 100, state.f[k] * 100, '%', (v) => {
      state.f[k] = v / 100
      j.fill(v / 100)
      child.forEach((x) => x.set(v))
    })
    let bt = document.createElement('button')
    bt.className = 'ico'
    bt.innerHTML = icon('chev')
    bt.title = label + ' joints'
    master.row.append(bt)
    let group = document.createElement('div')
    group.className = 'joints'
    group.hidden = true
    $('fingers').append(group)
    bt.onclick = () => {
      group.hidden = !group.hidden
      press(bt, !group.hidden)
    }
    ;['Base', 'Middle', 'Tip'].forEach((name, i) => {
      let sub = slider(group, name, 0, 100, j[i] * 100, '%', (v) => {
        j[i] = v / 100
        state.f[k] = (j[0] + j[1] + j[2]) / 3
        master.set(state.f[k] * 100)
      })
      sub.range.setAttribute('aria-label', label + ' ' + name)
      child.push(sub)
    })
  })
  for (let [label, key, max, scale] of [
    ['Spread', 'spread', 100, 100],
    ['Flex', 'wrist', 40, 1],
    ['Twist', 'twist', 60, 1],
  ])
    slider(
      $('wrist'),
      label,
      -max,
      max,
      state[key] * scale,
      scale === 1 ? '°' : '%',
      (v) => (state[key] = v / scale),
    )
}
on('neutral', () => {
  pose[which] = unposed()
  renderSliders()
  drawPose()
})
on('flip', () => {
  pose[-which] = structuredClone(pose[which])
  drawPose()
  toast('Pose mirrored')
})
function reset() {
  if (editing) setEdit(false)
  library(false)
  document.body.classList.remove('cinema')
  press($('full'), false)
  cfg = { ...base }
  wire = bones = false
  loop = hasProp = true
  mode = 'studio'
  $('view').classList.remove('dark')
  $('speed').value = '1'
  configure()
  choose('relax', 0, !matchMedia('(prefers-reduced-motion: reduce)').matches)
}
on('reset', reset)
let message
function toast(text) {
  clearTimeout(message)
  $('toast').textContent = text
  $('toast').hidden = false
  message = setTimeout(() => ($('toast').hidden = true), 2700)
}
let resume = false
for (let dialog of document.querySelectorAll('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  dialog.onclose = () => play(resume && !editing)
}
function pop(id) {
  resume = playing
  play(false)
  $(id).showModal()
}
on('help', () => pop('guide'))
const exportMode = () => $('choices').querySelector(':checked').value
on('export', () => {
  $('err').hidden = true
  $('spec').textContent = [
    cfg.sex === 'male' ? 'Male' : 'Female',
    cfg.side === 'both' ? 'Both hands' : cfg.side + ' hand',
    glabels[cfg.glove],
    $('triangles').textContent,
  ].join('  ·  ')
  const choices = [
    ['all', 'Animation library', 'All 20 clips with your customized hands'],
    ['single', 'Current clip', action.label + ' · 1 animation'],
    ['pose', editing ? 'Custom pose' : 'Current frame', 'Posed rig without animation'],
    ['bind', 'Bind pose', 'Rest skeleton for custom animation'],
  ]
  $('choices').innerHTML = choices
    .filter(([k]) => !editing || k !== 'single')
    .map(
      ([val, name, desc]) =>
        '<label class="option"><input type="radio" name="out" value="' +
        val +
        '" ' +
        (val === (editing ? 'pose' : 'all') ? 'checked' : '') +
        '><span>' +
        name +
        '<small>' +
        desc +
        '</small></span></label>',
    )
    .join('')
  $('withObj').hidden = true
  $('include').checked = hasProp
  $('choices').onchange = () => {
    $('withObj').hidden = !prop || !['pose', 'single'].includes(exportMode())
  }
  pop('out')
})
on('save', async () => {
  let button = $('save'),
    html = button.innerHTML
  button.disabled = true
  button.textContent = 'Preparing GLB…'
  $('err').hidden = true
  let mode = exportMode(),
    name =
      'Grip-' +
      cfg.sex +
      '-' +
      cfg.side +
      '-' +
      glabels[cfg.glove] +
      '-' +
      (mode === 'single' ? action.key : mode) +
      '.glb'
  let params = {
    cfg: { ...cfg },
    mode,
    t,
    action,
    include: $('include').checked,
    edit: editing && mode === 'pose' ? structuredClone(pose) : null,
  }
  try {
    await new Promise((r) => setTimeout(r, 40))
    download(await exportModel(params), name)
    $('out').close()
    toast('GLB prepared')
  } catch (e) {
    $('err').hidden = false
    $('err').textContent = 'Export failed. ' + e.message
    console.error(e)
  } finally {
    button.innerHTML = html
    button.disabled = false
  }
})
document.onkeydown = (e) => {
  if (
    e.target.matches('select,input') ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    document.querySelector('dialog[open]')
  )
    return
  const k = e.key.toLowerCase()
  if (k === ' ' && e.target.matches('button') && e.target.id !== 'play') return
  let id = { ' ': 'play', f: 'fit', b: 'bones', w: 'wire', arrowleft: 'previous', arrowright: 'next' }[k]
  if (id) {
    e.preventDefault()
    $(id).click()
  }
}
let prev = 0
function frame(ms) {
  let dt = Math.max(0, Math.min(0.08, (ms - prev) / 1000))
  prev = ms
  if (playing && !document.hidden) {
    t += (dt * Number($('speed').value)) / action.seconds
    if (t >= 1) {
      if (loop) t %= 1
      else {
        t = 1
        play(false)
      }
    }
    drawPose()
  }
  if (controls.update() || dirty) {
    for (const arm of arms)
      arm.extension?.(mode === 'fp' && !focusPart && camera.position.z > controls.target.z)
    renderer.render(scene, camera)
    dirty = false
  }
  requestAnimationFrame(frame)
}
async function run() {
  await initMaps()
  press($('looks'), true)
  press($('edit'), false)
  reset()
  function urlClip() {
    const clip = location.hash.slice(1)
    if (actions.some((a) => a.key === clip)) {
      mode = 'fp'
      choose(clip, clip === 'phone' ? 0.2 : 0, !matchMedia('(prefers-reduced-motion: reduce)').matches)
    }
  }
  window.addEventListener('hashchange', urlClip)
  urlClip()
  new ResizeObserver(() => {
    resize()
    if (focusPart) inspect(focusPart)
    else reframe()
  }).observe($('view'))
  controls.addEventListener('change', active)
  window.grip = {
    actions,
    choose,
    configure(newConfig) {
      Object.assign(cfg, newConfig)
      configure()
      reframe()
    },
    get arms() {
      return arms
    },
    get prop() {
      return prop
    },
    scene,
    camera,
    controls,
    generate: async (config, mode, key) =>
      download(
        await exportModel({
          cfg: { ...base, ...config },
          mode,
          action: actions.find((a) => a.key === key),
          include: true,
        }),
        'Grip.glb',
      ),
  }
  frame(performance.now())
  $('splash').hidden = true
  document.body.dataset.ready = 'yes'
  tellGallery('ready')
}
run().catch((e) => {
  console.error(e)
  $('splash').textContent = e.message
  document.body.dataset.error = e.stack
  tellGallery('error')
})
