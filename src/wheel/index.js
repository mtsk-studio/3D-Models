import {
  ArrowLeft,
  ArrowUpRight,
  Box,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Download,
  Gauge,
  Info,
  Layers,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
} from 'lucide'
import { createElement } from 'lucide'
import { fetchModel, transferSize } from '../download.js'
import { paint } from '../loading.js'
import { axles, WheelBench, maxSpeed } from './dynamics.js'
import { tireAudio } from './audio.js'
import { createStage, createStudio } from './studio.js'
import './wheel.css'

const shapes = {
  ArrowLeft,
  ArrowUpRight,
  Box,
  ChevronLeft,
  ChevronRight,
  Disc3,
  Download,
  Gauge,
  Info,
  Layers,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
}
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const spec =
  'https://bugatti-newsroom.imgix.net/6673edce31d99cf64fc74087/211122_BU_Chiron%20Super%20Sport_ENG.pdf'
export function mountWheel(dialog, file, meta, signal, progress, closeModel) {
  const root = document.createElement('section')
  root.className = 'immersive-view wh'
  root.style.visibility = 'hidden'
  const variants = { front: meta, rear: meta.rear }
  root.setAttribute('aria-label', 'Chiron Super Sport wheels')
  root.innerHTML = `
 <div class="wh-bar">
  <button type="button" data-action="back" aria-label="Back to library"><i data-symbol="ArrowLeft"></i><span>Library</span></button>
  <h2>Chiron Super Sport <span>Wheels</span></h2>
  <a class="wh-save" download="chiron-wheel.glb" aria-label="Download wheel GLB"><i data-symbol="Download"></i><span>Download </span><b>Front</b> GLB <small>${(meta.bytes / 1e6).toFixed(2)} MB</small></a>
 </div>
 <div class="wh-work">
 <div class="wh-scene">
  <div class="wh-canvas"></div>
  <div class="wh-axle">
    <div class="wh-positions" role="group" aria-label="Wheel position">
      <button type="button" data-axle="front" aria-pressed="true">Front <span>20″</span></button>
      <button type="button" data-axle="rear" aria-pressed="false">Rear <span>21″</span></button>
    </div>
    <span class="wh-id"></span>
  </div>
  <div class="wh-why" role="status" hidden>Bugatti specifies 20″ front wheels and wider 21″ rears.</div>
  <button class="wh-audio" type="button" aria-label="Mute tire and brake sounds" aria-pressed="true"><i data-symbol="Volume2"></i><i data-symbol="VolumeX"></i></button>
  <button class="wh-reset" title="Reset wheel and camera" aria-label="Reset wheel and camera"><i data-symbol="RotateCcw"></i></button>
  <div class="wh-views" role="group" aria-label="Camera views">
    <button data-angle="Studio" aria-pressed="true"><i data-symbol="Box"></i>Studio</button>
    <button data-angle="Face">Face</button><button data-angle="Tread">Tread</button>
    <button data-angle="Back">Back</button><button data-angle="Brake">Brake</button>
  </div>
  <span class="wh-tip">Drag to orbit · Scroll to zoom · Double-click to isolate</span>
 </div>
 <div class="wh-side">
  <div class="wh-switch" role="group" aria-label="Wheel mode">
    <button data-mode="test" aria-pressed="true"><i data-symbol="Gauge"></i>Brake test</button>
    <button data-mode="inspect" aria-pressed="false"><i data-symbol="Layers"></i>Parts</button>
  </div>
  <div class="wh-test">
   <div class="wh-read">
    <div><output id="wh-speed" aria-live="off">0</output><span>km/h</span></div>
    <div><output id="wh-rpm" aria-live="off">0</output><span>RPM</span></div>
   </div>
   <div class="wh-meter">
    <div class="wh-ticks"></div>
    <input type="range" min="0" max="${maxSpeed}" value="0" step="1" aria-label="Wheel speed in kilometers per hour" id="wh-set">
    <div class="wh-scale"><span>0</span><span>110</span><span>220</span><span>330</span><span>440</span></div>
   </div>
   <div class="wh-force">
    <label for="wh-pressure">Brake pressure <output id="wh-percent" for="wh-pressure">100%</output></label>
    <input type="range" min="10" max="100" step="1" value="100" id="wh-pressure">
   </div>
   <button class="wh-stop" aria-pressed="false"><i data-symbol="Disc3"></i><span>Apply brake</span></button>
   <div class="wh-result">
    <span class="wh-status" role="status">Set a speed to start</span>
    <div class="wh-stats" hidden><b></b><b></b></div>
   </div>
   <details class="wh-info">
    <summary><i data-symbol="Info"></i>How the test works</summary>
    <p>Bugatti specifies 10 × 20-inch rims with 285/30 ZR20 tires at the front and 13.5 × 21-inch rims with 355/25 ZR21 tires at the rear.</p>
    <p>This floating wheel shows equivalent road speed. Wheel rotation and RPM both use distance traveled and nominal tire diameter. At 440 km/h the front turns 3,438 RPM and the rear 3,284 RPM. Spokes may appear to reverse at some display rates. Apply the brake once to stop, or release it to hold the current speed.</p>
    <p>Full pressure follows Bugatti’s published stopping distances through 400 km/h. Higher speeds are estimates. Lower pressure scales the deceleration. This simulation omits tire slip, tire growth, heat and brake fade. Tire and brake sounds are synthesized.</p>
    <a href="${spec}" target="_blank" rel="noopener">Technical specifications <i data-symbol="ArrowUpRight"></i></a>
   </details>
  </div>
  <div class="wh-inspect" hidden>
   <div class="wh-select"><select aria-label="Assembly"></select></div>
   <div class="wh-sliders">
    <label>Explode<input type="range" value="0" min="0" max="100" id="wh-split"></label>
    <label>Rotate<input type="range" value="0" min="0" max="360" id="wh-turn"></label>
   </div>
   <div class="wh-search"><i data-symbol="Search"></i><input placeholder="Find a part" aria-label="Find a part" type="search" autocomplete="off"></div>
   <div class="wh-partbar"><button title="Previous part" aria-label="Previous part" data-nudge="-1"><i data-symbol="ChevronLeft"></i></button><span class="wh-count"></span><button title="Next part" aria-label="Next part" data-nudge="1"><i data-symbol="ChevronRight"></i></button></div>
   <div class="wh-list" role="group" aria-label="Individual components"></div>
   <button class="wh-all"><i data-symbol="RotateCcw"></i>Full wheel</button>
  </div>
 </div>
 </div>`
  const $ = (s) => root.querySelector(s),
    all = (s) => root.querySelectorAll(s)
  for (const el of all('[data-symbol]'))
    el.replaceWith(
      createElement(shapes[el.dataset.symbol], {
        width: 18,
        height: 18,
        'stroke-width': 1.75,
        'aria-hidden': 'true',
      }),
    )
  $('[data-action="back"]').onclick = closeModel
  const save = $('.wh-save'),
    notice = $('.wh-why')
  const options = all('[data-axle]')
  if (!meta.rear) $('.wh-positions').hidden = true
  const studios = {}
  let noteTimer,
    stage,
    lastRender = 0
  function showSelection(position) {
    const info = variants[position],
      { label, width, aspect, inches } = axles[position]
    save.href = file(info)
    save.download = info.filename
    save.setAttribute('aria-label', 'Download ' + position + ' wheel GLB')
    save.querySelector('b').textContent = label
    save.querySelector('small').textContent = (info.bytes / 1e6).toFixed(2) + ' MB'
    $('.wh-id').textContent = width + '/' + aspect + ' ZR' + inches
    root.dataset.axle = position
    for (const b of options) b.setAttribute('aria-pressed', String(position === b.dataset.axle))
  }
  showSelection('front')
  dialog.append(root)
  const bench = new WheelBench()
  const audio = tireAudio($('.wh-audio'), bench, signal)
  let studio,
    frame = 0,
    last = 0,
    dirty = true,
    active = false,
    mode = 'test',
    angle = 'Studio',
    previous = 0
  const knob = $('#wh-set'),
    pressure = $('#wh-pressure'),
    stop = $('.wh-stop'),
    status = $('.wh-status'),
    stats = $('.wh-stats')
  const select = $('.wh-select select'),
    search = $('.wh-search input'),
    list = $('.wh-list'),
    split = $('#wh-split'),
    turn = $('#wh-turn')
  let choices = [],
    selected = null
  function range(el) {
    el.style.setProperty('--fill', ((+el.value - el.min) / (el.max - el.min)) * 100 + '%')
  }
  for (const input of all('input[type=range]')) range(input)
  function set(el, value) {
    if (el.textContent !== value) el.textContent = value
  }
  function meters() {
    audio.update()
    const kmh = Math.round(bench.speed)
    set($('#wh-speed'), String(kmh))
    set($('#wh-rpm'), fmt.format(bench.rpm))
    knob.value = kmh
    range(knob)
    set($('#wh-percent'), pressure.value + '%')
    const action = bench.finished
      ? 'Run again at ' + Math.round(previous) + ' km/h'
      : bench.braking
        ? 'Release brake'
        : 'Apply brake'
    set(stop.querySelector('span'), action)
    stop.disabled = !bench.velocity && !bench.finished
    stop.setAttribute('aria-pressed', String(bench.braking))
    root.classList.toggle('wh-braking', bench.braking)
    const test = bench.braking || bench.finished
    stats.hidden = !test
    const estimate = (test ? bench.initial : bench.speed) > 400 ? ' · estimated' : ''
    set(
      status,
      bench.finished
        ? 'Stopped' + estimate
        : bench.braking
          ? 'Braking' + estimate
          : bench.velocity
            ? 'Ready to brake' + estimate
            : 'Set a speed to start',
    )
    if (test) {
      set(stats.firstElementChild, bench.elapsed.toFixed(2) + ' s')
      set(stats.lastElementChild, bench.distance.toFixed(1) + ' m')
    }
  }
  function tick() {
    frame = 0
    if (!active) return
    const running = mode === 'test' && bench.velocity > 0
    const clock = performance.now()
    if (running) advance(clock)
    const dt = lastRender ? (clock - lastRender) / 1000 : 1 / 60
    lastRender = running ? clock : 0
    if (dirty || running) {
      dirty = false
      if (mode === 'test') {
        if (bench.braking || bench.finished) meters()
        studio.pose(bench.turns, bench.braking ? bench.pressure : 0, 0)
      } else studio.pose(+turn.value / 360, 0, +split.value / 100)
      studio.render(mode === 'test' ? bench.rpm : 0, dt)
    }
    if (bench.velocity && mode === 'test') schedule()
  }
  function schedule() {
    if (active && !frame) frame = requestAnimationFrame(tick)
  }
  function redraw() {
    dirty = true
    schedule()
  }
  function advance(now = performance.now()) {
    if (mode === 'test' && last) bench.advance(Math.max(0, now - last) / 1000)
    last = now
  }
  function speed(v) {
    advance()
    bench.setSpeed(v)
    meters()
    redraw()
  }
  knob.oninput = () => {
    speed(+knob.value)
    if (bench.velocity) audio.unlock()
  }
  pressure.oninput = () => {
    advance()
    bench.pressure = +pressure.value / 100
    range(pressure)
    meters()
    redraw()
  }
  stop.onclick = () => {
    audio.unlock()
    advance()
    if (bench.finished) bench.setSpeed(previous)
    else if (bench.velocity) {
      if (!bench.braking) previous = bench.speed
      bench.toggle()
    }
    meters()
    redraw()
  }
  function highlight(name) {
    angle = name
    for (const btn of all('[data-angle]'))
      btn.setAttribute('aria-pressed', String(btn.dataset.angle === name))
  }
  function view(name) {
    if (mode === 'inspect' && name === 'Brake') {
      group('brakes')
      studio.aim('Brake')
    } else {
      if (mode === 'inspect' && select.value === 'brakes') group('all')
      studio.aim(name)
    }
    highlight(name)
    redraw()
  }
  for (const btn of all('[data-angle]')) btn.onclick = () => view(btn.dataset.angle)
  function switchMode(next) {
    if (next === mode) return
    advance()
    if (next === 'inspect') {
      turn.value = Math.round(bench.turns * 360)
      range(turn)
      bench.setSpeed(0)
    } else {
      bench.turns = +turn.value / 360
      bench.setSpeed(0)
    }
    mode = next
    root.dataset.mode = mode
    for (const tab of all('[data-mode]'))
      tab.setAttribute('aria-pressed', String(tab.dataset.mode === mode))
    $('.wh-test').hidden = mode !== 'test'
    $('.wh-inspect').hidden = mode !== 'inspect'
    meters()
    studio.mode(mode)
    if (mode === 'inspect') group(angle === 'Brake' ? 'brakes' : 'all', true)
    else {
      studio.aim(angle)
      meters()
    }
    redraw()
  }
  for (const btn of all('[data-mode]')) btn.onclick = () => switchMode(btn.dataset.mode)
  function mark() {
    const idx = choices.indexOf(selected)
    set(
      $('.wh-count'),
      idx < 0
        ? fmt.format(choices.length) + (choices.length === 1 ? ' part' : ' parts')
        : idx + 1 + ' / ' + fmt.format(choices.length),
    )
    for (const btn of all('[data-nudge]')) btn.disabled = !choices.length
    const old = list.querySelector('[aria-pressed="true"]')
    if (old) old.setAttribute('aria-pressed', 'false')
    const current = idx >= 0 ? list.children[idx] : null
    if (current) {
      current.setAttribute('aria-pressed', 'true')
      if (
        current.offsetTop < list.scrollTop ||
        current.offsetTop + current.offsetHeight > list.scrollTop + list.clientHeight
      )
        list.scrollTop = current.offsetTop - (list.clientHeight - current.offsetHeight) / 2
    }
  }
  function filter() {
    const words = search.value.trim().toLowerCase().split(/\s+/)
    choices = studio.parts(select.value).filter((item) => words.every((s) => item.key.includes(s)))
    const nodes = document.createDocumentFragment()
    for (const [index, item] of choices.entries()) {
      const b = document.createElement('button')
      b.textContent = item.label
      b.title = item.label
      b.dataset.index = index
      b.setAttribute('aria-pressed', 'false')
      nodes.append(b)
    }
    if (!choices.length) nodes.append('No matching parts')
    list.replaceChildren(nodes)
    list.scrollTop = 0
    mark()
  }
  function group(id, keep = false) {
    selected = null
    select.value = id
    search.value = ''
    split.value = 0
    range(split)
    studio.isolate(id)
    filter()
    if (!keep) highlight(studio.aimGroup(id))
    redraw()
  }
  function pick(item) {
    if (!item) return
    if (mode !== 'inspect') switchMode('inspect')
    if (!choices.includes(item)) group('all')
    if (selected === item) {
      group(select.value)
      return
    }
    selected = item
    split.value = 0
    range(split)
    studio.isolate(item)
    highlight(studio.aimGroup(item))
    mark()
    redraw()
  }
  select.onchange = () => group(select.value)
  search.oninput = () => {
    if (selected) {
      selected = null
      studio.isolate(select.value)
      highlight(studio.aimGroup(select.value))
    }
    filter()
    redraw()
  }
  list.onclick = (e) => {
    const b = e.target.closest('button')
    if (b) pick(choices[+b.dataset.index])
  }
  for (const b of all('[data-nudge]'))
    b.onclick = () => {
      let i = choices.indexOf(selected)
      if (i === -1 && +b.dataset.nudge === -1) i = 0
      const next = choices[(i + +b.dataset.nudge + choices.length) % choices.length]
      if (next !== selected) pick(next)
    }
  $('.wh-all').onclick = () => group('all')
  split.oninput = () => {
    const value = split.value
    if (selected || !studio.canExplode()) group('all')
    split.value = value
    range(split)
    studio.explode(+split.value / 100)
    highlight('Studio')
    redraw()
  }
  turn.oninput = () => {
    range(turn)
    redraw()
  }
  $('.wh-reset').onclick = () => {
    pressure.value = 100
    turn.value = 0
    split.value = 0
    for (const el of [pressure, turn, split]) range(el)
    speed(0)
    bench.turns = 0
    bench.pressure = 1
    lastRender = 0
    if (mode === 'inspect') group('all')
    view('Studio')
  }
  root.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') e.stopPropagation()
    if (!studio) return
    if (
      e.key === 'Escape' &&
      mode === 'inspect' &&
      (selected || select.value !== 'all' || search.value)
    ) {
      e.preventDefault()
      group('all')
    }
  })
  function hideNote() {
    clearTimeout(noteTimer)
    notice.hidden = true
  }
  function activate(position) {
    if (studio === studios[position] || !studios[position]) return
    advance()
    const oldGroup = select.value,
      splitValue = split.value
    studio?.enable(false)
    studio = studios[position]
    bench.axle = position
    showSelection(position)
    select.replaceChildren()
    for (const [id, label] of studio.groups) select.append(new Option(label, id))
    studio.enable(true)
    studio.mode(mode)
    if (mode === 'inspect') {
      const id = studio.groups.has(oldGroup) ? oldGroup : 'all'
      group(id, true)
      if (+splitValue && studio.canExplode()) {
        split.value = splitValue
        split.oninput()
      } else if (id === 'all' || id === 'brakes') view(angle)
      else highlight(studio.aimGroup(id))
    } else view(angle)
    meters()
    redraw()
  }
  async function open() {
    root.setAttribute('aria-busy', 'true')
    const positions = meta.rear ? ['front', 'rear'] : ['front']
    const total = positions.reduce((n, p) => n + transferSize(variants[p]), 0)
    const loaded = { front: 0, rear: 0 },
      pending = {}
    for (const p of positions) {
      const info = variants[p]
      pending[p] = fetchModel(
        file(info),
        info,
        signal,
        (n) => {
          loaded[p] = n
          progress.bytes(loaded.front + loaded.rear, total, 'Loading wheels…')
        },
        pending.front,
      )
    }
    // Download together, parse in sequence to bound temporary decoder memory.
    const values = await Promise.all(Object.values(pending))
    signal.throwIfAborted()
    progress.stage(86, 'Preparing wheels…')
    await paint()
    signal.throwIfAborted()
    stage = await createStage($('.wh-canvas'), signal)
    if (signal.aborted) {
      stage.dispose()
      return
    }
    for (const position of positions) {
      delete pending[position]
      const next = await createStudio(
        stage,
        values.shift(),
        signal,
        redraw,
        pick,
        progress,
        position,
        variants[position],
      )
      if (signal.aborted) {
        next.dispose()
        return
      }
      studios[position] = next
    }
    activate('front')
    await progress.finish()
    signal.throwIfAborted()
    dialog.classList.add('immersive')
    root.style.visibility = ''
    root.setAttribute('aria-busy', 'false')
    active = true
    last = performance.now()
    studio.resize()
    redraw()
    $('.wh-canvas canvas').focus({ preventScroll: true })
    if (meta.rear) {
      notice.hidden = false
      noteTimer = setTimeout(hideNote, 7000)
    }
  }
  for (const btn of options) btn.onclick = () => activate(btn.dataset.axle)
  return {
    ready: open(),
    dispose() {
      hideNote()
      active = false
      cancelAnimationFrame(frame)
      audio.dispose()
      for (const item of Object.values(studios)) item.dispose()
      stage?.dispose()
      studio = null
      root.remove()
      dialog.classList.remove('immersive')
    },
  }
}
