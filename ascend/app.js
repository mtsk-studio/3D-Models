import { paint } from '../src/loading.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { elevator, layout, pitch } from './controller.mjs'
import { build } from './model.js'
import { env } from './finish.js'
import { bind } from './rig.mjs'
import { screens, lightButtons } from './display.js'
import { skyline } from './sky.js'
import { acoustics } from './sound.js'
import { download } from './save.js'
const $ = (id) => document.getElementById(id),
  { min, max, abs, sin, cos, PI } = Math,
  clamp = (x, l, h) => max(l, min(x, h))
const V = (...q) => new T.Vector3(...q),
  world = $('world')
function fail(e) {
  if (parent !== window) parent.postMessage('ascend:error', location.origin)
  console.error(e)
  document.body.dataset.error = String(e)
  $('loading').hidden = false
  $('loadmsg').textContent =
    'Could not start the viewer. Please use WebGL 2 with hardware acceleration. ' + e.message
}
async function main() {
  if (parent !== window) {
    parent.postMessage('ascend:building', location.origin)
    await paint()
  }
  const renderer = new T.WebGLRenderer({
    canvas: world,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(60, 1, 0.016, 740)
  scene.background = new T.Color(0xc6cdd1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.01
  scene.environment = env(renderer).texture
  scene.environmentIntensity = 0.81
  const sky = skyline(scene)
  const basement = new T.Group()
  const block = new T.Mesh(
    new T.BoxGeometry(4.1, 41, 0.16),
    new T.MeshStandardMaterial({ color: 0x52606c }),
  )
  block.position.set(0, -20.5, 1.69)
  basement.add(block)
  for (let j = 0; j < 11; j++) {
    const strip = new T.Mesh(
      new T.BoxGeometry(3.95, 0.085, 0.06),
      new T.MeshStandardMaterial({ emissive: 0xffdab3, emissiveIntensity: 1.1 }),
    )
    strip.position.set(0, -j * pitch - 1.82, 1.56)
    basement.add(strip)
  }
  scene.add(basement)
  const haze = new T.FogExp2(0xf4e0c9, 0.016)
  const ambient = new T.HemisphereLight(0xfff7ee, 0xc4cad4, 0.85),
    sun = new T.DirectionalLight(0xfff5e7, 1.71),
    rim = new T.DirectionalLight(0xb8ddff, 1.15)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  sun.shadow.normalBias = 0.007
  sun.shadow.bias = -0.00022
  scene.add(sun.target)
  sun.position.set(5, 8, -4)
  rim.position.set(-4, 4, 6)
  const cabinLight = new T.PointLight(0xffe8cd, 3.45, 3.48, 1.9),
    hallLight = new T.PointLight(0xffead4, 6.34, 5.7, 1.82)
  scene.add(ambient, sun, rim, cabinLight, hallLight)
  // One clock and one input owner. Cameras can detach while the simulation continues.
  const orbit = new OrbitControls(camera, world)
  orbit.enableDamping = true
  orbit.dampingFactor = 0.13
  orbit.enabled = false
  orbit.enablePan = false
  orbit.minDistance = 0.71
  orbit.maxDistance = 540
  const cast = new T.Raycaster(),
    mouse = new T.Vector2(),
    hits = new ButtonPicker()
  function ButtonPicker() {
    const entries = [],
      geo = new T.PlaneGeometry(1, 1),
      mat = new T.MeshBasicMaterial()
    this.make = (buttons) => {
      entries.length = 0
      for (const b of buttons) {
        let mesh = new T.Mesh(geo, mat)
        mesh.scale.set(b.width, b.height, 1)
        mesh.position.set(b.width > 0.17 ? 0.05 : 0, 0, 0.031)
        mesh.userData.b = b
        entries.push(mesh)
      }
    }
    this.check = (e) => {
      if (outer()) return
      mouse.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
      cast.setFromCamera(mouse, camera)
      let active = entries.filter((o) => o.userData.b.hall === (view === 'Landing' ? at : -1))
      for (let q of active) {
        q.updateMatrix()
        q.matrixWorld.multiplyMatrices(q.userData.b.base.matrixWorld, q.matrix)
      }
      const found = cast.intersectObjects(active, false)[0]
      if (found && found.distance < 5.3) return found.object.userData.b
    }
  }
  const sound = acoustics()
  let levels,
    places,
    rate = 1,
    zoomed = false,
    hoverKey = null,
    objects = {},
    farLandings
  let m,
    sim,
    s,
    rig,
    view = 'Cabin',
    at = 1,
    last = 0,
    toastTime = 0,
    angle = 0,
    drag = null,
    x = 0,
    z = 0,
    pan = 0,
    tilt = 0,
    walk = {},
    watch = true,
    full = false,
    rear = false,
    emergency = false,
    lastFollow = 0,
    inExport = false,
    dirty = true,
    rest = 8
  const views = ['Cabin', 'Panel', 'Landing', 'Shaft', 'Drive']
  const outer = () => view === 'Shaft' || view === 'Drive'
  function tip(text, ms = 2550) {
    $('toast').textContent = text
    $('toast').hidden = false
    clearTimeout(toastTime)
    toastTime = setTimeout(() => ($('toast').hidden = true), ms)
  }
  function signal(event, state) {
    sound.cue(event, state)
    if (event === 'Obstruction') tip('Entrance blocked · Reopening')
    if (event === 'Alarm') tip('Local alarm test · No external call')
  }
  function proxies(n) {
    const panels = new T.InstancedMesh(
      new T.BoxGeometry(2.66, 2.45, 0.09),
      new T.MeshStandardMaterial({ color: 0x72685e, metalness: 0.4, roughness: 0.54 }),
      n,
    )
    panels.frustumCulled = false
    panels.visible = false
    scene.add(panels)
    return panels
  }
  function dispose(old) {
    const list = new Set()
    old.root.traverse((o) => {
      if (!o.isMesh) return
      list.add(o.geometry)
      list.add(o.material)
      if (o.material.map) list.add(o.material.map)
      if (o.material.emissiveMap) list.add(o.material.emissiveMap)
    })
    scene.remove(old.root)
    for (let q of list) q.dispose()
  }
  function btn(parent, id, text, title, fn) {
    let q = document.createElement('button')
    q.id = id
    q.textContent = text
    q.title = title
    q.onclick = fn
    $(parent).appendChild(q)
  }
  function refresh(upper = 4, below = 1, style = 0) {
    const config = layout(upper, below)
    const next = build(config.n, style, below)
    if (m) dispose(m)
    if (farLandings) {
      scene.remove(farLandings)
      farLandings.geometry.dispose()
      farLandings.material.dispose()
      farLandings.dispose()
    }
    farLandings = proxies(config.n)
    m = next
    objects = {}
    m.root.traverse((o) => {
      if (o.name) objects[o.name] = o
    })
    sim = elevator(m.n, signal, below)
    s = sim.s
    levels = s.levels
    places = s.places
    zoomed = false
    rate = 1
    set('speed', '1×')
    $('picker').hidden = true
    $('labelHover').hidden = true
    $('active').textContent = summary(upper, below) + ' · ' + $('style').options[style].text
    $('pickInfo').textContent = 'Press a floor to queue a stop. Amber rings show pending requests.'
    $('pickGrid').replaceChildren()
    $('pick').hidden = s.n <= 7
    $('floors').hidden = s.n > 7
    $('dest').placeholder = upper > 1 ? String(upper) : 'G'
    m.root.traverse((o) => {
      if (o.isMesh) {
        o.updateMatrix()
        o.matrixAutoUpdate = false
      }
      if (o.isMesh && !o.material.transparent && !o.material.alphaTest && !o.material.emissiveMap) {
        o.castShadow = true
        o.receiveShadow = true
      }
    })
    scene.add(m.root)
    hits.make(m.buttons)
    rig = bind(m.root, m.n)
    rig(s)
    screens(m, s)
    lightButtons(m, s, 0)
    $('floors').replaceChildren()
    $('level').replaceChildren()
    for (let i = 0; i < s.n; i++) {
      btn(s.n > 7 ? 'pickGrid' : 'floors', 'f' + i, levels[i], levels[i] + ' · ' + places[i], () =>
        press(i),
      )
      if (i === below) $('f' + i).classList.add('ground')
      $('level').add(new Option(levels[i] + ' · ' + places[i], String(i)))
    }
    $('floors').style.flex = s.n
    $('beam').checked = $('emerg').checked = $('vent').checked = emergency = false
    $('load').value = s.load
    angle = 0
    at = below
    watch = true
    full = false
    setView('Cabin')
    hideDrawer()
    last = 0
    dirty = true
  }
  function summary(upper, below) {
    const n = upper + below + 1
    return (
      n +
      ' stops · ' +
      (below === 0 ? 'G' : below === 1 ? 'B' : 'B' + below) +
      ' to ' +
      (upper || 'G') +
      ' · ' +
      ((n - 1) * pitch).toFixed(1) +
      ' m'
    )
  }
  function check() {
    let a = $('upper').valueAsNumber,
      b = $('below').valueAsNumber
    let valid = $('upper').validity.valid && $('below').validity.valid && a + b > 0
    set(
      'countText',
      valid
        ? summary(a, b)
        : a === 0 && b === 0
          ? 'Add at least one stop above or below G.'
          : 'Enter whole numbers within the limits.',
    )
    $('apply').disabled = !valid
    return valid
  }
  function fields(upper, below, style) {
    $('upper').value = upper
    $('below').value = below
    $('style').selectedIndex = style
    check()
  }
  function speed() {
    rate = rate === 8 ? 1 : rate * 2
    set('speed', rate + '×')
    tip(rate === 1 ? 'Real time' : 'Travel playback · ' + rate + '×', 1200)
  }
  function picker() {
    const opening = $('picker').hidden
    hideDrawer()
    $('picker').hidden = !opening
    if (opening) {
      $('dest').value = ''
      set('pickInfo', 'Choose one or more stops. Use B for the first basement.')
      if (!matchMedia('(pointer:coarse)').matches) $('dest').focus()
    }
  }
  function travelTo(value) {
    const v = value.trim().toUpperCase()
    let i =
      v === 'B' && s.ground
        ? s.ground - 1
        : v === 'B1' && s.ground === 1
          ? 0
          : levels.indexOf(v === '0' ? 'G' : v)
    if (i < 0) {
      set('pickInfo', 'Unknown floor. Choose a destination below.')
      return
    }
    press(i)
    $('picker').hidden = true
    world.focus()
  }
  function press(action, hall = -1) {
    sound.init()
    const button = m.buttons.find((b) => b.action === action && b.hall === hall)
    if (!button) return
    button.until = performance.now() + 192
    sound.cue('Click')
    const ok = hall === -1 ? sim.press(action) : sim.call(hall, action)
    if (!ok) {
      if (action === 'open') tip('Doors interlocked during travel')
      if (action === 'close')
        tip(sim.blocked() ? 'Clear the doorway or reduce the load' : 'Wait for doors to open fully')
    }
    if (ok && hall >= 0 && s.queue[hall])
      tip((action > 0 ? 'Up' : 'Down') + ' call registered · ' + places[hall])
    if (action === 'fan') tip(s.fan ? 'Ventilation on' : 'Ventilation off')
    ui()
    dirty = true
  }
  function updateView() {
    for (let name of views) $('v' + name).classList.toggle('on', name === view)
    $('zoom').hidden = view !== 'Panel' || s.n < 9
    set('zoom', zoomed ? 'Full panel' : 'Zoom panel')
    $('landing').hidden = view !== 'Landing'
    $('level').value = at
    $('readings').hidden = !outer()
    $('walk').hidden = outer() || view === 'Panel'
    $('follow').classList.toggle('on', watch && view === 'Shaft' && !full)
    $('all').classList.toggle('on', full && view === 'Shaft')
    for (let i = 0; i < s.n; i++) {
      m.lobbies[i].visible = !outer()
      m.landings[i].visible = !outer() || full
    }
    for (let o of sky) o.visible = !outer()
    scene.fog = outer() ? null : haze
    $('tips').textContent = {
      Cabin: 'Press a floor in the car  ·  Drag to look  ·  WASD to walk  ·  V for skyline',
      Panel: 'Click the buttons  ·  O to open  ·  C to close  ·  Esc for cabin',
      Landing: 'Call the lift with a hall arrow  ·  Walk through open doors with W',
      Shaft: 'Drag to orbit  ·  Scroll to zoom  ·  Choose a floor to run the lift',
      Drive: '1:1 traction  ·  Drag to orbit  ·  Scroll to zoom  ·  Select a destination',
    }[view]
    dirty = true
  }
  function setView(name, landingIndex) {
    drag = null
    walk = {}
    view = name
    s.occupant = false
    zoomed = false
    $('labelHover').hidden = true
    hoverKey = null
    orbit.enabled = outer()
    rear = false
    full = false
    if (name === 'Shaft') {
      watch = true
      lastFollow = s.y
      orbit.target.set(0.1, s.y + 1.36, 0)
      camera.position
        .copy(orbit.target)
        .add(V(-4.97, 2.82, -7.895).multiplyScalar(max(1, 0.93 / camera.aspect)))
    } else if (name === 'Drive') {
      watch = false
      orbit.target.set(0.48, m.hy - 0.24, 0)
      camera.position
        .copy(orbit.target)
        .add(V(2.47, 1.64, -4.62).multiplyScalar(max(1, 1.05 / camera.aspect)))
    } else if (name === 'Landing') {
      at = landingIndex ?? s.indicator
      x = -0.2
      z = -4.28
      pan = PI
      tilt = -0.089
    } else if (name === 'Panel') {
      x = 0.918
      z = -0.064
      pan = 0
      tilt = 0
    } else {
      x = 0.015
      z = 0.79
      pan = -0.065
      tilt = -0.172
    }
    if (outer()) {
      orbit.update()
      orbit.saveState()
    }
    updateView()
    resize(false)
  }
  function resize(adjust = true) {
    let w = innerWidth,
      h = innerHeight
    renderer.setPixelRatio(min(devicePixelRatio, 1.8, Math.sqrt(2450000 / (w * h))))
    renderer.setSize(w, h, false)
    let a = (camera.aspect = w / h)
    camera.near = outer() ? (full ? 0.2 : 0.06) : 0.016
    camera.far = outer() ? 740 : 350
    camera.fov = outer()
      ? 42
      : view === 'Panel'
        ? (2 *
            Math.atan((zoomed ? max(0.442, 0.265 / a) : max(h < 520 ? 1.28 : 1.02, 0.33 / a)) / 0.92) *
            180) /
          PI
        : view === 'Landing'
          ? max(56, min(93, (2 * Math.atan(1.51 / (2.88 * a)) * 180) / PI))
          : max(63, min(93, (2 * Math.atan(1.31 / (1.785 * a)) * 180) / PI))
    if (view === 'Cabin' && a < 0.87 && !rear && abs(pan) < 0.1) pan = -0.27
    camera.updateProjectionMatrix()
    if (adjust && outer() && !full) setView(view)
    dirty = true
  }
  function enter(from) {
    view = from
    s.occupant = false
    updateView()
    resize(false)
  }
  function updateWalk(dt) {
    if (view === 'Panel' || outer()) return
    let f = +!!walk.KeyW - +!!walk.KeyS,
      r = +!!walk.KeyD - +!!walk.KeyA
    let ds = (dt * 1.53) / max(1, Math.hypot(f, r))
    let dx = (r * cos(pan) - f * sin(pan)) * ds,
      dz = (-r * sin(pan) - f * cos(pan)) * ds
    let access = s.brake && s.door > 0.58 && (view === 'Cabin' || at === s.floor)
    let slot = s.door * 0.62 - 0.174
    let nx = x + dx,
      nz = z + dz
    if (view === 'Landing') {
      nx = clamp(nx, -2.57, 1.821)
      nz = max(nz, -4.971)
      if (nx < -1.38 && nz < -4.22) {
        if (x >= -1.38) nx = -1.38
        else nz = -4.22
      }
    } else {
      nx = clamp(nx, -0.96, 0.96)
      nz = min(nz, 0.798)
    }
    if (!access || abs(nx) > slot) {
      if (z >= -0.789) {
        nz = max(nz, -0.789)
      } else if (z <= -1.676) {
        nz = min(nz, -1.676)
      } else nx = clamp(nx, -max(0, slot), max(0, slot))
    }
    if (view === 'Cabin' && nz < -1.202 && access) {
      at = s.floor
      enter('Landing')
    } else if (view === 'Landing' && nz >= -1.202 && access) enter('Cabin')
    x = nx
    z = nz
    s.occupant = (view === 'Cabin' || at === s.floor) && abs(x) < 0.605 && z < -0.811 && z > -1.633
    if (f || r) dirty = true
  }
  function look() {
    if (outer()) {
      if (view === 'Shaft' && watch) {
        const d = s.y - lastFollow
        orbit.target.y += d
        camera.position.y += d
        lastFollow = s.y
      }
      if (orbit.update()) dirty = true
    } else {
      camera.position.set(
        x,
        (view === 'Landing' ? at * pitch : s.y) + (view === 'Panel' ? (zoomed ? 1.28 : 1.322) : 1.531),
        z,
      )
      camera.rotation.set(tilt, pan, 0, 'YXZ')
      camera.updateMatrixWorld()
    }
  }
  function onKey(e) {
    if (e.code === 'Escape') {
      e.preventDefault()
      if (!$('picker').hidden) {
        $('picker').hidden = true
        world.focus()
      } else if (!$('drawer').hidden) hideDrawer()
      else if (document.body.classList.contains('hide')) document.body.classList.remove('hide')
      else if (view === 'Cabin' && !$('gallery').hidden) $('gallery').click()
      else setView('Cabin')
      return
    }
    if (e.ctrlKey || e.altKey || e.metaKey || e.target.matches('select,input')) return
    sound.init()
    if (e.repeat) return
    const k = e.key.toUpperCase()
    if (s.n > 7 && /^[0-9B]$/.test(k)) {
      e.preventDefault()
      if ($('picker').hidden) picker()
      $('dest').focus()
      $('dest').value = k
      set('pickInfo', 'Type your destination, then press Enter.')
      return
    }
    if (levels.includes(k)) press(levels.indexOf(k))
    if (k === 'F') drawer('install')
    if (k === 'O') press('open')
    if (k === 'C') press('close')
    if (k === 'U') document.body.classList.toggle('hide')
    if (k === 'H') drawer('instructions')
    if (k === 'V') {
      if (view !== 'Cabin') setView('Cabin')
      rear = !rear
      pan = rear ? PI : -0.065
      tilt = rear ? -0.03 : -0.172
      x = 0
      z = rear ? -0.64 : 0.79
      s.occupant = false
      dirty = true
    }
    if (['KeyW', 'KeyS', 'KeyA', 'KeyD'].includes(e.code)) walk[e.code] = 1
  }
  function hideDrawer() {
    $('picker').hidden = true
    $('drawer').hidden = true
    walk = {}
    world.focus({ preventScroll: true })
  }
  function drawer(k) {
    if (!$('drawer').hidden && !$(k).hidden) {
      hideDrawer()
      return
    }
    $('picker').hidden = true
    $('labelHover').hidden = true
    if (k === 'install') fields(s.upper, s.ground, m.style)
    $('heading').textContent = {
      install: 'Floors & finish',
      settings: 'Elevator settings',
      files: 'Export models',
      instructions: 'How to ride',
    }[k]
    for (const id of ['settings', 'files', 'instructions', 'install']) $(id).hidden = id !== k
    $('drawer').hidden = false
    $('drawer').scrollTop = 0
    walk = {}
  }
  async function configure(upper, below, style) {
    if (inExport) return
    $('busy').firstElementChild.textContent = 'Building ' + (upper + below + 1) + ' stops…'
    $('busy').hidden = false
    try {
      await new Promise((ok) => setTimeout(ok, 60))
      refresh(upper, below, style)
      tip(summary(upper, below))
    } catch (e) {
      console.error(e)
      tip(e.message, 5000)
    } finally {
      $('busy').hidden = true
    }
  }
  function inputs() {
    const hosted = window.parent !== window && location.search.includes('gallery')
    if (hosted) {
      document.body.classList.add('hosted')
      $('gallery').hidden = false
      $('gallery').onclick = () => parent.postMessage('ascend:exit', location.origin)
    }
    $('upper').oninput = $('below').oninput = check
    $('building').onsubmit = (e) => {
      e.preventDefault()
      if (check())
        configure($('upper').valueAsNumber, $('below').valueAsNumber, $('style').selectedIndex)
    }
    $('default').onclick = () => fields(4, 1, 0)
    $('installation').onclick =
      $('layoutLink').onclick =
      $('editFloors').onclick =
        () => drawer('install')
    $('jump').onsubmit = (e) => {
      e.preventDefault()
      travelTo($('dest').value)
    }
    $('dismiss').onclick = () => {
      $('picker').hidden = true
      world.focus()
    }
    $('pick').onclick = picker
    $('speed').onclick = speed
    $('zoom').onclick = () => {
      zoomed = !zoomed
      updateView()
      resize(false)
    }
    for (let name of views)
      btn('views', 'v' + name, name, name, () => {
        hideDrawer()
        setView(name)
      })
    document.addEventListener('pointerdown', () => sound.init(), { passive: true })
    window.addEventListener('keydown', onKey)
    window.onkeyup = (e) => {
      delete walk[e.code]
    }
    window.onblur = () => {
      walk = {}
      drag = null
    }
    document.addEventListener('visibilitychange', () => {
      last = 0
      dirty = true
    })
    window.onresize = () => resize()
    world.onpointerdown = (e) => {
      $('picker').hidden = true
      $('labelHover').hidden = true
      if (outer()) {
        hideDrawer()
        return
      }
      if (!$('drawer').hidden) hideDrawer()
      world.setPointerCapture(e.pointerId)
      drag = { x: e.clientX, y: e.clientY, pan, tilt, far: false }
    }
    world.onpointermove = (e) => {
      if (outer()) return
      if (!drag) {
        const b = hits.check(e)
        if (b !== hoverKey) {
          hoverKey = b || null
          world.style.cursor = b ? 'pointer' : view === 'Panel' ? 'default' : 'grab'
          $('labelHover').hidden = !b
          if (b)
            $('labelHover').textContent =
              b.hall >= 0
                ? b.action === 1
                  ? 'Call up'
                  : 'Call down'
                : typeof b.action === 'number'
                  ? levels[b.action] + ' · ' + places[b.action]
                  : b.action === 'alarm'
                    ? 'Test alarm'
                    : b.action === 'fan'
                      ? 'Fan'
                      : b.action + ' doors'
        }
        if (b) {
          $('labelHover').style.left = min(innerWidth - 143, e.clientX + 16) + 'px'
          $('labelHover').style.top = e.clientY - 26 + 'px'
        }
        return
      }
      let dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (Math.hypot(dx, dy) > 5) drag.far = true
      if (view !== 'Panel' && drag.far) {
        pan = drag.pan + dx * 0.004
        tilt = clamp(drag.tilt + dy * 0.004, -1.35, 1.35)
        dirty = true
      }
    }
    world.onpointerup = (e) => {
      if (!drag || outer()) return
      if (!drag.far) {
        let b = hits.check(e)
        if (b) press(b.action, b.hall)
      }
      drag = null
    }
    world.onpointercancel = () => (drag = null)
    world.onpointerleave = () => {
      $('labelHover').hidden = true
      hoverKey = null
    }
    for (let [id, k] of [
      ['fw', 'KeyW'],
      ['bw', 'KeyS'],
    ]) {
      $(id).onpointerdown = (e) => {
        $(id).setPointerCapture(e.pointerId)
        walk[k] = 1
      }
      $(id).onlostpointercapture = $(id).onpointerup = $(id).onpointercancel = () => delete walk[k]
    }
    $('level').onchange = (e) => {
      setView('Landing', +e.target.value)
      world.focus()
    }
    $('up').onclick = () => press(1, at)
    $('dn').onclick = () => press(-1, at)
    $('open').onclick = () => press('open')
    $('closeDoor').onclick = () => press('close')
    $('follow').onclick = () => setView('Shaft')
    $('all').onclick = () => {
      setView('Shaft')
      watch = false
      full = true
      orbit.target.set(0.14, (m.hy - 0.65) / 2, 0)
      camera.position.copy(orbit.target).add(
        V(-0.56, 0.12, -1)
          .normalize()
          .multiplyScalar((m.hy + 4) * 1.78),
      )
      orbit.update()
      updateView()
    }
    $('sound').onclick = () => {
      const enabled = sound.toggle()
      $('mute').toggleAttribute('hidden', enabled)
      $('sound').classList.toggle('off', !enabled)
      tip(enabled ? 'Sound on' : 'Sound off')
    }
    $('help').onclick = () => drawer('instructions')
    $('config').onclick = () => drawer('settings')
    $('save').onclick = () => drawer('files')
    $('close').onclick = hideDrawer
    $('hide').onclick = () => {
      hideDrawer()
      document.body.classList.add('hide')
    }
    $('show').onclick = () => document.body.classList.remove('hide')
    $('vent').onchange = () => press('fan')
    $('beam').onchange = (e) => {
      s.beam = e.target.checked
      if (s.beam && s.phase === 'Closed') sim.press('open')
      dirty = true
    }
    $('load').oninput = (e) => {
      const before = s.load
      if (sim.setLoad(+e.target.value) && s.load > 1000 && before <= 1000) sound.cue('Overload')
      dirty = true
    }
    $('emerg').onchange = (e) => {
      emergency = e.target.checked
      dirty = true
    }
    $('restart').onclick = () => configure(s.upper, s.ground, m.style)
    for (let part of ['full', 'shaft', 'cab'])
      $(part + 'GLB').onclick = async () => {
        if (inExport) return
        inExport = true
        $('busy').firstElementChild.textContent =
          'Preparing ' +
          s.n +
          '-stop ' +
          (part === 'cab' ? 'cabin' : part === 'shaft' ? 'shaft' : 'elevator') +
          '…'
        $('busy').hidden = false
        try {
          await new Promise((r) => setTimeout(r, 60))
          await download(m.n, m.style, part, dispose, m.ground)
          tip('GLB ready')
        } catch (e) {
          console.error(e)
          tip('Export failed · ' + e.message, 7000)
        } finally {
          last = 0
          inExport = false
          $('busy').hidden = true
        }
      }
  }
  const stats = [
    'Car height',
    'Counterweight',
    'Car speed',
    'Acceleration',
    'Sheave',
    'Shaft power',
    'Door locks',
    'Brake',
  ]
  for (let [i, v] of stats.entries())
    $('stats').insertAdjacentHTML('beforeend', '<div>' + v + '<strong id="r' + i + '"></strong></div>')
  function set(id, val) {
    let node = $(id)
    if (node.textContent !== val) node.textContent = val
  }
  function ui() {
    const blocked = sim.blocked()
    const bar =
      s.load > 1000
        ? 'Overload'
        : blocked && s.phase === 'Open'
          ? 'Blocked'
          : s.phase === 'Travel'
            ? (s.dir > 0 ? '↑ ' : '↓ ') + abs(s.v).toFixed(1) + ' m/s'
            : s.phase
    const qty = s.queue.filter((v) => v & 1).length
    set('pick', qty ? 'Stops · ' + qty : 'Choose floor')
    set('floor', levels[s.indicator])
    set('place', places[s.indicator])
    set('status', bar)
    $('status').style.color = blocked ? '#ff975e' : ''
    const code = s.indicator + '|' + s.queue.join('')
    if (m.lastQueue !== code) {
      m.lastQueue = code
      for (let i = 0; i < s.n; i++) {
        $('f' + i).setAttribute('aria-pressed', Boolean(s.queue[i] & 1))
        $('f' + i).classList.toggle('here', s.indicator === i)
        $('f' + i).classList.toggle('queued', !!(s.queue[i] & 1))
      }
    }
    $('up').disabled = at === s.n - 1
    $('dn').disabled = at === 0
    $('up').classList.toggle('on', !!(s.queue[at] & 2))
    $('dn').classList.toggle('on', !!(s.queue[at] & 4))
    $('open').classList.toggle('down', s.phase === 'Opening')
    $('closeDoor').classList.toggle('down', s.phase === 'Closing')
    $('load').disabled = s.phase !== 'Open'
    $('vent').checked = s.fan
    set('kg', s.load + ' kg')
    set(
      'loadmsg2',
      s.load > 1000
        ? 'Overload. Reduce payload to 1,000 kg or less.'
        : s.phase === 'Open'
          ? 'Change the load while the doors are open.'
          : 'Open the doors at a landing to change load.',
    )
    if (outer()) {
      let t = sim.telemetry()
      ;[
        s.y.toFixed(2) + ' m',
        t.counterY.toFixed(2) + ' m',
        s.v.toFixed(2) + ' m/s',
        s.a.toFixed(2) + ' m/s²',
        t.rpm.toFixed(1) + ' rpm',
        t.kW.toFixed(2) + ' kW',
        s.locks ? 'Locked' : s.lockStroke > 0 ? 'Actuating' : 'Released',
        s.brakeStroke === 1 ? 'Set' : s.brakeStroke === 0 ? 'Released' : 'Actuating',
      ].forEach((v, i) => set('r' + i, v))
    }
  }
  function render(dt, now) {
    let remain = dt
    while (remain > 0) {
      const slice = min(remain, 0.04)
      updateWalk(slice)
      sim.tick(slice * (s.phase === 'Travel' ? rate : 1))
      remain -= slice
    }
    rig(s)
    if (s.fan) angle = (angle + dt * 17) % (2 * PI)
    objects.Ventilator.rotation.y = angle
    lightButtons(m, s, now)
    screens(m, s)
    look()
    const exterior = outer(),
      dark = emergency && !exterior
    const visibleIndex = view === 'Landing' ? at : s.indicator
    farLandings.visible = full && s.n > 12
    if (farLandings.visible && farLandings.userData.floor !== s.indicator) {
      let j = 0
      const transform = new T.Matrix4()
      for (let i = 0; i < s.n; i++)
        if (abs(i - s.indicator) >= 3)
          farLandings.setMatrixAt(j++, transform.makeTranslation(0, i * pitch + 1.23, -1.31))
      farLandings.count = j
      farLandings.instanceMatrix.needsUpdate = true
      farLandings.userData.floor = s.indicator
    }
    for (let i = 0; i < s.n; i++) {
      m.lobbies[i].visible =
        !exterior && i === visibleIndex && (view === 'Landing' || s.door > 0 || z < -0.65)
      m.landings[i].visible = exterior
        ? full && (s.n <= 12 || Math.abs(i - s.indicator) < 3)
        : i === visibleIndex && (view === 'Landing' || s.door > 0 || z < -0.65)
    }
    const inside = view === 'Cabin' || view === 'Panel'
    const frontView = inside && Math.cos(pan) > 0.91 && Math.abs(tilt) < 0.41
    for (let o of sky) o.visible = !exterior && !frontView
    sky[0].position.y = camera.position.y
    sky[1].position.y = sky[2].position.y = s.ground * pitch
    sky[1].scale.y = Math.max(0.55, s.upper / 54)
    const underground = camera.position.y < s.ground * pitch && !exterior
    sky[1].visible = sky[2].visible = sky[0].visible && !underground
    basement.visible = !exterior && !frontView && s.ground > 0
    basement.position.y = s.ground * pitch
    for (let name of ['Machine', 'Suspension', 'Counterweight', 'Governor'])
      objects[name].visible = exterior
    objects.Hoistway.visible = exterior || !frontView
    objects.CarFrame.visible = exterior
    renderer.shadowMap.enabled = exterior && !full
    if (exterior) {
      let mid = full ? m.hy * 0.5 : view === 'Drive' ? m.hy : s.y + 1.5
      const d = full ? 18 : 5.4
      Object.assign(sun.shadow.camera, { left: -d, right: d, top: d, bottom: -d, near: 0.1, far: 58 })
      sun.shadow.camera.updateProjectionMatrix()
      sun.target.position.set(0, mid, 0)
      sun.position.set(-12, mid + 18, -10)
    } else {
      sun.target.position.set(0, 0, 0)
      sun.position.set(5, 8, -4)
    }
    m.m.Lamp.emissive.set(dark ? 0xff6622 : m.style === 2 ? 0xc9eeff : 0xffdeb0)
    m.m.Lamp.emissiveIntensity = dark ? 0.38 : 3
    scene.environmentIntensity = dark ? 0.205 : exterior ? 0.75 : 0.74
    ambient.intensity = dark ? 0.16 : exterior ? 0.86 : 0.73
    sun.intensity = dark ? 0.05 : exterior ? 3.4 : 0.78
    rim.intensity = dark ? 0.09 : exterior ? 1.45 : 0.48
    cabinLight.position.set(0.18, s.y + 2.229, -0.212)
    cabinLight.color.set(dark ? 0xff6537 : m.style === 2 ? 0xe5f6ff : 0xffecd5)
    cabinLight.intensity = dark ? 0.81 : 2.7
    hallLight.intensity = dark ? 0.68 : 6.52
    hallLight.position.set(0, (view === 'Landing' ? at : s.indicator) * pitch + 2.41, -3.44)
    sound.update(s)
    ui()
    const anim =
      dirty ||
      !['Open', 'Closed'].includes(s.phase) ||
      s.fan ||
      s.alarm ||
      s.queue.some(Boolean) ||
      m.buttons.some((q) => q.until + 70 > now)
    if (anim) rest = 4
    if (rest > 0) {
      rest--
      renderer.render(scene, camera)

      if (outer()) world.style.cursor = 'grab'
      dirty = false
    }
  }
  function frame(now) {
    const dt = last ? min(0.23, (now - last) * 0.001) : 0
    last = now
    if (
      !dirty &&
      rest === 0 &&
      !outer() &&
      !s.fan &&
      !s.alarm &&
      !s.queue.some(Boolean) &&
      !Object.keys(walk).length &&
      s.phase === 'Closed'
    ) {
      requestAnimationFrame(frame)
      return
    }
    render(dt, now)
    requestAnimationFrame(frame)
  }
  resize(false)
  inputs()
  refresh()
  if (parent !== window) {
    parent.postMessage('ascend:rendering', location.origin)
    await paint()
  }
  render(0, 0)
  $('loading').hidden = true
  document.body.dataset.ready = 'yes'
  /*TEST*/
  if (!surfaceReady()) return
  requestAnimationFrame(frame)
  function surfaceReady() {
    if (!$('gallery').hidden) parent.postMessage('ascend:ready', location.origin)
    return true
  }
}
main().catch(fail)
