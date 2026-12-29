import { Vector3 } from 'three'
import { Antenna, Bot, Clapperboard, Info, Pause, Play, RotateCcw } from 'lucide'
import { $, icon, mark, options, range, toggle } from './rig-ui.js'
import { pipMotion, motions, joints } from './pip-motion.js'
import './pip.css'

const panelHtml = `
  <div id="rig-tabs">${options('PIP-01 controls', ['Motion', 'Pose', 'Details'])}</div>
  <div id="pip-motion">
    <div class="rig-top"><b>Animation</b><span id="pip-time"></span></div>
    <div id="pip-clips">${options('Animation clip', motions)}</div>
    <div id="pip-transport">
      <button id="pip-play"></button>
      <input type="range" min="0" max="1000" value="0" id="pip-seek" aria-label="Animation position"/>
      <select id="pip-speed" aria-label="Playback speed">
        <option value="0.25">0.25×</option><option value="0.5">0.5×</option><option value="1" selected>1×</option>
        <option value="1.5">1.5×</option><option value="2">2×</option>
      </select>
    </div>
    <div class="rig-top"><b>Expression</b></div>
    <div id="pip-eyes">${options('Eye gesture', ['Blink', 'Wink'])}</div>
  </div>
  <div id="pip-pose" hidden>
    ${joints.map(([field, label, min, max]) => range('pip-' + field, label, min, max)).join('')}
  </div>
  <div id="pip-systems">
    ${toggle('pip-mast', 'Extend antenna')}
    <button id="rig-reset">Reset rig</button>
  </div>
`

export function attachRig({ object, animations, renderer, request, setView, onInteract }) {
  const rig = pipMotion(object, animations)
  const { state } = rig
  const durations = new Map(animations.map((a) => [a.name, a.duration]))
  const panel = $('#rig-panel'),
    views = $('#rig-views')
  panel.innerHTML = panelHtml
  const cameras = {
    Full: { center: new Vector3(0, 0.3, 0), scale: 1.07 },
    Face: { center: new Vector3(-0.004, 0.38, 0.035), normal: new Vector3(0.05, 0.01, 1), scale: 0.56 },
    Pack: { center: new Vector3(0, 0.226, -0.095), normal: new Vector3(-0.25, 0.15, -1), scale: 0.49 },
    Soles: { center: new Vector3(0, 0.038, 0.021), normal: new Vector3(0.08, -1, 0.22), scale: 0.47 },
  }
  views.innerHTML = options('Robot viewpoint', Object.keys(cameras))
  function select(container, value) {
    for (const b of $(container).querySelectorAll('button')) mark(b, b.dataset.value === value)
  }
  function aim(value) {
    select('#rig-views', value)
    $('#tip').classList.toggle('over-model', value !== 'Full')
    onInteract()
    setView(cameras[value])
  }
  for (const b of views.querySelectorAll('button')) b.onclick = () => aim(b.dataset.value)
  select('#rig-views', 'Full')
  setView(cameras.Full)
  const play = $('#pip-play'),
    mast = $('#pip-mast'),
    seek = $('#pip-seek')
  mast.prepend(icon(Antenna))
  mast.onclick = () => {
    state.extended = !state.extended
    mast.setAttribute('aria-checked', state.extended)
    request()
  }
  function playback(playing) {
    state.playing = playing
    play.replaceChildren(icon(playing ? Pause : Play, 17))
    play.setAttribute('aria-label', playing ? 'Pause animation' : 'Play animation')
    request()
  }
  play.onclick = () => playback(!state.playing)
  seek.oninput = () => {
    playback(false)
    state.progress = +seek.value / 1000
  }
  $('#pip-speed').onchange = (e) => {
    state.speed = +e.target.value
  }
  for (const b of panel.querySelectorAll('#pip-clips button')) {
    b.onclick = () => {
      state.motion = b.dataset.value
      state.progress = 0
      state.expression = null
      select('#pip-clips', state.motion)
      playback(true)
    }
  }
  for (const b of panel.querySelectorAll('#pip-eyes button')) {
    b.onclick = () => {
      state.expression = { name: b.dataset.value, t: 0 }
      request()
    }
  }
  const pose = Object.fromEntries(joints.map(([key]) => [key, 0]))
  function adjust(key, value) {
    const input = $('#pip-' + key)
    pose[key] = value
    input.value = value
    input.nextElementSibling.textContent = value + '°'
    input.setAttribute('aria-valuetext', value + '°')
    request()
  }
  for (const [key] of joints) $('#pip-' + key).oninput = (e) => adjust(key, +e.target.value)
  function tab(value) {
    select('#rig-tabs', value)
    const details = value === 'Details'
    $('#desc').hidden = $('#stats').hidden = !details
    $('#pip-systems').hidden = details
    $('#pip-motion').hidden = value !== 'Motion'
    $('#pip-pose').hidden = value !== 'Pose'
    if (value === 'Pose') {
      playback(false)
      state.expression = null
      state.pose = pose
    } else if (value === 'Motion') {
      state.pose = null
      request()
    }
  }
  panel.querySelectorAll('#rig-tabs button').forEach((b, i) => {
    b.prepend(icon([Clapperboard, Bot, Info][i], 15))
    b.onclick = () => tab(b.dataset.value)
  })
  function reset() {
    rig.reset()
    mast.setAttribute('aria-checked', 'true')
    $('#pip-speed').value = '1'
    for (const [key] of joints) adjust(key, 0)
    select('#pip-clips', 'Idle')
    tab('Motion')
    playback(false)
  }
  $('#rig-reset').prepend(icon(RotateCcw, 14))
  $('#rig-reset').onclick = () => {
    reset()
    aim('Full')
  }
  reset()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) playback(true)
  const time = $('#pip-time')
  return {
    advance(dt) {
      const moving = rig.advance(dt)
      const duration = durations.get(state.motion)
      const value = Math.round(1000 * state.progress)
      if (+seek.value !== value) seek.value = value
      const label = (duration * state.progress).toFixed(1) + ' / ' + duration.toFixed(1) + ' s'
      if (time.textContent !== label) {
        time.textContent = label
        seek.setAttribute('aria-valuetext', label)
      }
      renderer.shadowMap.needsUpdate = true
      return moving
    },
    dispose() {
      $('#tip').classList.remove('over-model')
      panel.replaceChildren()
      views.replaceChildren()
      $('#desc').hidden = $('#stats').hidden = false
    },
  }
}
