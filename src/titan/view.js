import { createHall } from './bay.mjs'
import files from './files.json'
import { openAssets } from './assets.js'
import { inflate, equipment, rebuild } from './unpack.js'
import { cabInstruments } from './Cab.mjs'
import { outdoor } from './Obstacles.mjs'
import { loaded } from './join.js'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { createTitan } from './TitanRig.mjs'
export async function start(window, base, signal, exit) {
  const { document } = window
  const touch = window.matchMedia('(pointer: coarse), (max-width: 650px)')
  const slow = document.querySelector('#touch [data-k="ShiftLeft"]')
  slow.onclick = () => (slow.ariaPressed = String(slow.ariaPressed !== 'true'))
  const { fetchPack, fetchDownload } = openAssets(signal)
  let testYard, stepTime, frame, resourcePromise
  const requestAnimationFrame = (fn) => {
    if (!signal.aborted) frame = window.requestAnimationFrame(fn)
  }
  const $ = (id) => document.getElementById(id),
    V = (...p) => new T.Vector3(...p),
    { PI, sin, cos, min, max, abs } = Math
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(32, 1, 0.01, 135),
    canvas = $('c'),
    r = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    })
  r.shadowMap.enabled = true
  r.shadowMap.type = T.PCFShadowMap
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 1.14
  const gen = new T.PMREMGenerator(r),
    room = new RoomEnvironment(),
    environment = gen.fromScene(room, 0.035)
  scene.environment = environment.texture
  gen.dispose()
  room.dispose()
  scene.environmentIntensity = 0.81
  const sun = new T.DirectionalLight(0xffefd7, 2.89),
    rim = new T.DirectionalLight(0xeaf2ff, 2.11)
  sun.castShadow = true
  sun.position.set(3, 7, 5)
  rim.position.set(-2, 4, -5)
  Object.assign(sun.shadow.camera, {
    left: -3.5,
    right: 3.5,
    top: 3.5,
    bottom: -3.5,
    near: 0.2,
    far: 25,
  })
  sun.shadow.camera.updateProjectionMatrix()
  const shadowSize = window.innerWidth <= 850 ? 1024 : 2048
  sun.shadow.mapSize.set(shadowSize, shadowSize)
  sun.shadow.normalBias = 0.003
  sun.shadow.bias = -0.00012
  scene.add(sun, sun.target, rim, new T.HemisphereLight(0xd8e8ff, 0xdacdbb, 0.78))
  const floor = new T.Mesh(
    new T.PlaneGeometry(230, 230),
    new T.MeshStandardMaterial({ color: 0xc3c4c0, roughness: 0.87 }),
  )
  floor.rotation.x = -PI / 2
  floor.position.y = -0.002
  floor.receiveShadow = true
  scene.background = new T.Color(0xd5d7d8)
  scene.fog = new T.FogExp2(0xd5d7d8, 0.029)
  scene.add(floor)
  let ac = document.createElement('canvas')
  ac.width = ac.height = 128
  let ctx = ac.getContext('2d'),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, '#100c0aee')
  grad.addColorStop(0.37, '#100c0aa8')
  grad.addColorStop(1, '#110d0a00')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  let ao = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(ac),
    transparent: true,
    depthWrite: false,
  })
  function shade(o, x, z, w, d) {
    let s = new T.Mesh(new T.PlaneGeometry(w, d), ao)
    s.rotation.x = -PI / 2
    s.position.set(x, 0.002, z)
    o.add(s)
  }
  const orbit = new OrbitControls(cam, canvas),
    models = {},
    raw = {},
    ls = [],
    keys = new Set(),
    home = 'TITAN T30'
  orbit.enableDamping = true
  orbit.maxPolarAngle = PI * 0.494
  orbit.minDistance = 0.14
  orbit.maxDistance = 22
  let rig,
    truck,
    active,
    mode = 'Studio',
    current = home,
    dirty = true,
    auto = false,
    elapsed = 0,
    flash = false,
    head = false,
    cargo = null,
    last = 0,
    opened = false,
    beacon,
    turn = 0,
    baseDist = 0,
    mobile = () => window.innerWidth <= 805 || window.innerHeight <= 650
  orbit.addEventListener('change', () => (dirty = true))
  function seatFov() {
    return max(72, min(87, (2 * Math.atan(1.28 / (window.innerWidth / window.innerHeight)) * 180) / PI))
  }
  function resize() {
    if (simulation && !chase) cam.fov = seatFov()
    r.setPixelRatio(
      min(
        1.8,
        window.devicePixelRatio,
        Math.sqrt((simulation ? 1560000 : 2500000) / window.innerWidth / window.innerHeight),
      ),
    )
    r.setSize(window.innerWidth, window.innerHeight, false)
    cam.aspect = window.innerWidth / window.innerHeight
    cam.clearViewOffset()
    if (!$('panel').hidden && !mobile())
      cam.setViewOffset(
        window.innerWidth,
        window.innerHeight,
        window.innerWidth > 1050 ? 125 : 110,
        0,
        window.innerWidth,
        window.innerHeight,
      )
    if (window.innerWidth < 600 && !$('panel').hidden)
      cam.setViewOffset(
        window.innerWidth,
        window.innerHeight,
        0,
        window.innerHeight * 0.174,
        window.innerWidth,
        window.innerHeight,
      )
    cam.updateProjectionMatrix()
    dirty = true
  }
  function panel(b) {
    $('panel').hidden = !b
    $('toggle').classList.toggle('on', b)
    resize()
  }
  const views = {
    Studio: [[0.61, 0.318, 1], [0.342, 1.124, 0], 4.16],
    Side: [[0, 0.044, 1], [0.528, 1.165, 0], 4.37],
    Rear: [[-1, 0.353, 0.79], [-0.075, 1.104, 0], 3.91],
    Mast: [[1, 0.29, 0.45], [1.174, 1.134, 0], 4.03],
    Cab: [[0.705, 0.33, 1], [0.019, 1.324, 0], 1.67],
    Driver: null,
  }
  function shot(name) {
    $('help').style.color = name === 'Driver' ? '#ffad20' : ''
    mode = name
    orbit.enabled = name !== 'Driver'
    for (let b of $('views').children) b.classList.toggle('on', b.innerText === name)
    cam.fov = orbit.enabled ? 32 : 78
    resize()
    if (!orbit.enabled) return
    let [dir, pt, diam] = views[name] || views.Studio
    let center = V(...pt),
      ratio = min(1, cam.aspect * (mobile() || $('panel').hidden ? 1 : 0.758))
    if (active !== truck) {
      let box = new T.Box3().setFromObject(active)
      center = box.getCenter(V())
      diam = box.getSize(V()).length() * 1.07
    } else {
      if (name !== 'Cab') {
        let h = rig.state.height
        center.y += h * 0.27
        diam += h * 0.78
      }
      center.add(truck.position)
    }
    baseDist =
      (diam / (2 * Math.tan((cam.fov * PI) / 360))) *
      max(1, (window.innerWidth < 600 ? 1.19 : 0.99) / ratio)
    orbit.target.copy(center)
    cam.position.copy(center).addScaledVector(V(...dir).normalize(), baseDist)
    orbit.update()
  }
  const inputs = {}
  function slider(k, label, a, b, unit, defaultVal = 0) {
    let e = document.createElement('label')
    e.innerHTML =
      label +
      '<output></output><input type=range min="' +
      a +
      '" max="' +
      b +
      '" step=".001" value="' +
      defaultVal +
      '">'
    $('sliders').append(e)
    const q = e.lastChild
    inputs[k] = (v) => {
      q.value = v
      e.firstElementChild.textContent =
        unit === 'mm'
          ? Math.round(v * 1000) + ' mm'
          : unit === 'm'
            ? v.toFixed(2) + ' m'
            : Math.round(v) + '°'
    }
    q.oninput = () => {
      demo(false)
      if (k === 'steer') keys.clear()
      let old = rig.state.height
      if (k === 'height' && rig.state.tilt < 0) q.value = max(+q.value, -rig.state.tilt * 0.026)
      if (k === 'tilt' && +q.value < 0 && old < -0.026 * q.value) {
        rig.set({ height: -0.026 * q.value })
        inputs.height(rig.state.height)
      }
      inputs[k](+q.value)
      rig.set({
        [k]: +q.value,
        [k === 'height' ? 'liftLever' : k === 'tilt' ? 'tiltLever' : 'spreadLever']: 0.86,
      })
      if (k === 'height' && orbit.enabled && mode !== 'Cab') {
        let dh = +q.value - old
        cam.position
          .sub(orbit.target)
          .multiplyScalar((4.16 + 0.78 * q.value) / (4.16 + 0.78 * old))
          .add(orbit.target)
        orbit.target.y += dh * 0.27
        cam.position.y += dh * 0.27
        orbit.update()
      }
      dirty = true
    }
    q.onchange = () => {
      rig.set({ liftLever: 0, tiltLever: 0, spreadLever: 0 })
      dirty = true
    }
    inputs[k](defaultVal)
  }
  function update() {
    for (let k in inputs) inputs[k](rig.state[k])
    dirty = true
  }
  function demo(b) {
    auto = b
    elapsed = 0
    $('demo').innerHTML = b ? 'Ⅱ &nbsp; Stop' : '▷ &nbsp; Demo'
    $('demo').classList.toggle('on', b)
    if (!b && rig) rig.set({ liftLever: 0, spreadLever: 0, tiltLever: 0 })
  }
  function lights() {
    ls.forEach((l) => (l.intensity = head ? 6 : 0))
    beacon.intensity = flash ? 1.8 : 0
    $('lights').classList.toggle('on', head)
    $('flash').classList.toggle('on', flash)
    truck.traverse((o) => {
      if (o.material?.name === 'Headlamp') o.material.emissiveIntensity = head ? 5 : 0.22
      if (o.material?.name === 'Amber') o.material.emissiveIntensity = flash ? 1.79 : 0.23
    })
    dirty = true
  }
  function load(q) {
    if (cargo) {
      cargo.removeFromParent()
      cargo.position.set(0, 0, 0)
      cargo.quaternion.identity()
    }
    parked = false
    deep = true
    $('place').innerText = 'Set down'
    $('nudge').innerText = 'Depth +'
    $('nudge').disabled = false
    $('loads').hidden = !q
    cargo = models[q]
    $('load').value = q
    if (cargo) {
      rig.load.add(cargo)
      cargo.position.set(0, 0, 0)
      rig.set({ spacing: 0.562 })
      inputs.spacing(0.562)
    }
    inputs.spacing(cargo ? 0.562 : rig.state.spacing)
    $('sliders').children[2].lastChild.disabled = !!cargo
    dirty = true
  }
  function reset() {
    demo(false)
    load('')
    turn = 0
    truck.position.set(0, 0, 0)
    truck.rotation.y = 0
    rig = createTitan(truck)
    opened = head = flash = false
    lights()
    update()
    $('hatch').classList.remove('on')
    shot('Studio')
  }
  function select(name) {
    playing?.stopAllAction()
    playing = null
    reset()
    active.removeFromParent()
    current = name
    active = models[name]
    scene.add(active)
    let b = active === truck
    yard.visible = b && wasYard
    grid.visible = yard.visible
    $('yard').hidden = !b
    $('action').hidden = !spare[name]
    $('action').innerText = 'Play'
    for (let id of ['views', 'help', 'toggle', 'demo', 'motion']) $(id).hidden = !b
    panel(!mobile() && b)
    shot('Studio')
  }
  const loader = new GLTFLoader()
  const sharedTextures = new Map()
  async function parse(k, b) {
    const g = await loader.parseAsync(b, '')
    signal.throwIfAborted()
    raw[k] = b
    const obj = (models[k] = g.scene)
    if (g.animations.length && k !== home) spare[k] = g.animations[0]
    obj.traverse((q) => {
      if (q.isMesh) {
        q.castShadow = true
        q.receiveShadow = true
        if (q.material.map) q.material.map.anisotropy = 4
        if (k !== home)
          for (const prop of ['map', 'metalnessMap', 'roughnessMap']) {
            const tex = q.material[prop]
            if (!tex?.name) continue
            const key = tex.name + '|' + tex.colorSpace
            const prev = sharedTextures.get(key)
            if (!prev) sharedTextures.set(key, tex)
            else if (prev !== tex) {
              q.material[prop] = prev
              tex.dispose()
            }
          }
      }
    })
  }
  async function extras() {
    if (!resourcePromise)
      resourcePromise = (async () => {
        const entries = equipment(base, await inflate(await fetchPack()), files.assets)
        for (const [k, b] of Object.entries(entries)) await parse(k, b)
        yard.add(makeYard())
      })().catch((e) => {
        resourcePromise = null
        throw e
      })
    return resourcePromise
  }
  async function withAssets(fn) {
    if (resuming) return
    busy('Loading equipment…')
    try {
      await extras()
      signal.throwIfAborted()
      fn()
    } catch (e) {
      if (!signal.aborted) {
        $('asset').value = current
        $('load').value = ''
        note('Equipment unavailable. Please try again.')
        console.error(e)
      }
    } finally {
      if (!signal.aborted) busy()
    }
  }
  function busy(message) {
    $('busy').hidden = !message
    $('busy').firstElementChild.textContent = message || ''
  }
  async function init() {
    await parse(home, base)
    for (const k of [home, ...Object.keys(files.assets)])
      $('asset').add(new window.Option(k.replaceAll('_', ' '), k))
    $('exit').onclick = exit
    $('yard').onclick = () =>
      withAssets(() => {
        yard.visible = wasYard = !yard.visible
        $('yard').classList.toggle('on', wasYard)
        dirty = true
      })
    $('action').onclick = () => {
      if (playing) {
        playing.stopAllAction()
        playing = null
        $('action').innerText = 'Play'
        dirty = true
        return
      }
      playing = new T.AnimationMixer(active)
      const a = playing.clipAction(spare[current])
      a.setLoop(T.LoopPingPong, Infinity)
      a.play()
      $('action').innerText = 'Stop'
    }
    $('place').onclick = place
    $('nudge').onclick = () => {
      deep = !deep
      cargo.position.x = deep ? 0 : 0.095
      $('nudge').innerText = deep ? 'Depth +' : 'Depth −'
      dirty = true
    }
    active = truck = models[home]
    rig = createTitan(truck)
    scene.add(truck)
    shade(truck, -0.134, 0, 3.97, 1.93)
    for (let s of [-1, 1]) {
      shade(truck, 0.75, s * 0.49, 0.66, 0.51)
      shade(truck, -0.89, s * 0.457, 0.58, 0.457)
      let q = new T.SpotLight(0xe6f6ff, 0, 9, 0.475, 0.55, 1.5)
      truck.getObjectByName(s > 0 ? 'Light_R' : 'Light_L').add(q)
      q.target.position.set(4, -1.5, 0)
      q.add(q.target)
      ls.push(q)
    }
    beacon = new T.SpotLight(0xff7600, 0, 4, 0.51, 0.45, 1.5)
    truck.getObjectByName('Beacon_spot').add(beacon)
    beacon.target.position.set(2, -1, 0)
    beacon.add(beacon.target)
    for (let k in views) {
      let b = document.createElement('button')
      b.innerText = k
      b.onclick = () => (k === 'Driver' ? enterRun() : shot(k))
      $('views').append(b)
    }
    slider('height', 'Lift', 0, 2.8, 'm')
    slider('tilt', 'Tilt', -5, 9, '°')
    slider('spacing', 'Fork centres', 0.25, 0.89, 'mm', 0.562)
    slider('steer', 'Rear steer', -48, 48, '°')
    $('asset').onchange = (e) => withAssets(() => select(e.target.value))
    $('load').onchange = (e) => withAssets(() => load(e.target.value))
    $('toggle').onclick = () => panel($('panel').hidden)
    $('reset').onclick = reset
    $('demo').onclick = () =>
      withAssets(() => {
        demo(!auto)
        if (auto) {
          if ((!cargo || parked) && models.Freight) load('Freight')
          flash = true
          lights()
          rig.set({ height: 1.51 })
          shot('Studio')
        }
      })
    $('motion').onclick = openGuide
    $('lights').onclick = () => {
      head = !head
      lights()
    }
    $('flash').onclick = () => {
      flash = !flash
      lights()
    }
    $('hatch').onclick = () => {
      opened = !opened
      $('hatch').classList.toggle('on', opened)
      dirty = true
    }
    function download(url, name) {
      let e = document.createElement('a')
      e.href = url
      e.download = name
      e.click()
      setTimeout(() => URL.revokeObjectURL(url), 35000)
    }
    installFiles(download)
    installRun()
    $('export').onclick = () => {
      let q = cargo && !parked ? $('load').value : ''
      let data = q ? loaded(raw[home], raw[q], deep ? 0 : 0.095) : raw[current]
      download(
        URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' })),
        q ? 'Titan_' + q + '.glb' : current + '.glb',
      )
    }
    $('png').onclick = () => {
      yard.visible = false
      grid.visible = false
      scene.background = null
      floor.visible = false
      truck.traverse((o) => {
        if (o.material === ao) o.visible = false
      })
      r.render(scene, cam)
      download(canvas.toDataURL(), current + '.png')
      scene.background = new T.Color(0xd5d7d8)
      floor.visible = true
      yard.visible = wasYard && active === truck
      truck.traverse((o) => {
        if (o.material === ao) o.visible = true
      })
      dirty = true
    }
    window.onresize = () => {
      if (simulation) {
        resize()
        return
      }
      if (mobile()) panel(false)
      resize()
      shot(mode)
    }
    window.onkeydown = (e) => {
      if ($('files').open || $('manual').open) return
      if (e.code === 'Escape') {
        e.preventDefault()
        if (!e.repeat) {
          if (simulation) exitRun()
          else exit()
        }
        return
      }
      if (!$('busy').hidden) return
      if (
        !simulation &&
        active === truck &&
        ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(e.code) &&
        !e.repeat
      ) {
        enterRun()
        return
      }
      if (simulation) {
        if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
        keys.add(e.code)
        return
      }
      if (e.code === 'Space' && active === truck) e.preventDefault()
      if (e.code === 'KeyH' && !e.repeat) {
        document.body.classList.toggle('hide')
        resize()
      }
      keys.add(e.code)
    }
    window.onkeyup = (e) => keys.delete(e.code)
    window.onblur = () => {
      keys.clear()
      if (simulation && !$('manual').open) openGuide()
    }
    panel(!mobile())
    reset()
    tick(0)
    $('loading').hidden = true
    document.body.dataset.ready = 1
  }
  function tick(ms) {
    let dt = min(simulation ? 0.11 : 0.065, (ms - last) / 1000)
    last = ms
    if (simulation && $('manual').open) {
      return requestAnimationFrame(tick)
    }
    if (simulation) renderRun(dt)
    else if (active === truck) {
      let a = rig.state
      if (auto) {
        elapsed += dt
        rig.set({
          height: 0.045 + 0.988 * (1 - cos(elapsed)),
          tilt: 2.75 * (1 - cos(elapsed)),
          liftLever: sin(elapsed),
          tiltLever: sin(elapsed) * 0.6,
        })
        update()
      }
      if (abs(a.hood - Number(opened)) > 0.0001) {
        rig.set({ hood: a.hood + Math.sign(opened - a.hood) * min(1.47 * dt, abs(opened - a.hood)) })
        dirty = true
      }
      if (flash) {
        rig.set({ beacon: a.beacon + dt * 8 })
        dirty = true
      }
      grid.visible = yard.visible
      if (cargo && !parked) cargo.position.y = max(-0.053, -0.021 - a.height)
      if (!orbit.enabled) {
        truck.getObjectByName('Driver_Eyes').getWorldPosition(cam.position)
        cam.lookAt(cam.position.clone().add(V(cos(turn), -0.269, -sin(turn))))
      }
    }
    if (playing) {
      playing.update(dt)
      dirty = true
    }
    if (orbit.enabled) orbit.update()
    if (dirty) {
      sun.target.position.copy(active.position)
      sun.position.copy(active.position).add(V(3, 7, 5))
      r.render(scene, cam)
      dirty = false
    }
    requestAnimationFrame(tick)
  }

  let station = null,
    minimal = true,
    simulation = null,
    hall,
    driveScene,
    lookAz = 0,
    lookPitch = -0.254,
    chase = false,
    accumulator = 0,
    drag = null,
    resuming = false,
    completed = false,
    carried = false,
    simTime = 0
  const clamp = (v, l, h) => max(l, min(h, v)),
    held = (k) => (keys.has(k) ? 1 : 0)
  const footprintShape = new T.PlaneGeometry(1.93, 1.77)
  function beginRun() {
    slow.ariaPressed = String(touch.matches)
    if (simulation) {
      simulation.dispose()
      scene.remove(driveScene)
    }
    driveScene = new T.Group()
    simulation = testYard(wasYard)
    for (let wall of wasYard ? course.bounds : hall.bound) simulation.wall(...wall)
    for (let l of simulation.loads) {
      l.mesh = models[l.name].clone()
      const footprint = new T.Mesh(footprintShape, ao)
      footprint.rotation.x = -PI / 2
      driveScene.add(footprint)
      l.footprint = footprint
      driveScene.add(l.mesh)
    }
    scene.add(driveScene)
    station.reset()
    accumulator = 0
    simTime = 0
    carried = completed = false
    keys.clear()
    lookAz = chase ? 0.72 : 0
    lookPitch = chase ? -0.44 : -0.254
    rig.set({ height: 0, tilt: 0, distance: 0, steer: 0, hood: 0 })
    dirty = true
  }
  async function enterRun() {
    if (resuming || simulation || !$('busy').hidden) return
    resuming = true
    try {
      $('pilot').innerText = 'Loading…'
      busy('Preparing drive mode…')
      const [engine] = await Promise.all([import('./Dynamics.mjs'), extras()])
      await engine.ready()
      signal.throwIfAborted()
      ;({ stepTime, testYard } = engine)
      if (current !== home) {
        $('asset').value = home
        select(home)
      }
      reset()
      panel(false)
      orbit.enabled = false
      yard.visible = wasYard
      grid.visible = true
      hall ??= createHall(models)
      if (!wasYard) scene.add(hall.root)
      document.body.classList.add('sim')
      document.body.classList.remove('hide')
      cam.fov = seatFov()
      cam.near = 0.023
      resize()
      chase = false
      $('camera').innerText = 'Chase'
      flash = true
      lights()
      floor.material.color.setHex(0x808588)
      scene.fog.density = 0.013
      station ??= cabInstruments(truck, r, scene)
      beginRun()
      canvas.focus()
    } catch (e) {
      if (!signal.aborted) {
        console.error(e)
        note('Drive unavailable. Check your connection and try again.')
      }
    } finally {
      resuming = false
      busy()
      $('pilot').innerText = 'Drive mode'
    }
  }
  function exitRun() {
    if (!simulation) return
    station.show(false)
    document.body.classList.remove('inside', 'focus')
    simulation.dispose()
    simulation = null
    scene.remove(hall.root, driveScene)
    keys.clear()
    drag = null
    document.body.classList.remove('sim')
    yard.visible = wasYard
    grid.visible = wasYard
    cam.near = 0.01
    floor.material.color.setHex(0xc3c4c0)
    scene.fog.density = 0.029
    panel(!mobile())
    reset()
  }
  function changeCamera() {
    chase = !chase
    lookAz = chase ? 0.72 : 0
    lookPitch = chase ? -0.44 : -0.254
    $('camera').innerText = chase ? 'First person' : 'Chase'
    cam.fov = chase ? 54 : seatFov()
    cam.updateProjectionMatrix()
  }
  function centre() {
    station?.centre()
    lookAz = 0
    lookPitch = chase ? -0.39 : -0.254
  }
  function openGuide() {
    keys.clear()
    $('terrain').value = wasYard ? 'out' : 'in'
    $('terrain').hidden = !!simulation
    $('go').innerText = simulation ? 'Resume' : 'Start driving'
    $('manual').showModal()
  }
  function installRun() {
    $('manualBtn').onclick = openGuide
    $('return').onclick = () => $('manual').close()
    $('manual').onclose = () => {
      last = performance.now()
      canvas.focus()
    }
    $('go').onclick = () => {
      $('manual').close()
      if (simulation) return
      wasYard = $('terrain').value === 'out'
      $('yard').classList.toggle('on', wasYard)
      enterRun()
    }
    $('pilot').onclick = enterRun
    $('leave').onclick = exitRun
    $('replay').onclick = beginRun
    $('camera').onclick = changeCamera
    $('look').onclick = centre
    $('headlights').onclick = () => {
      head = !head
      lights()
    }
    $('hudBtn').onclick = () => {
      minimal = !minimal
    }
    canvas.tabIndex = 0
    canvas.addEventListener('pointerdown', (e) => {
      if (!simulation) return
      canvas.setPointerCapture(e.pointerId)
      drag = [e.clientX, e.clientY]
    })
    canvas.addEventListener('pointermove', (e) => {
      if (!simulation || !drag) return
      lookAz -= (e.clientX - drag[0]) * 0.006
      lookPitch = clamp(lookPitch - (e.clientY - drag[1]) * 0.005, -1.05, 0.49)
      drag = [e.clientX, e.clientY]
    })
    canvas.addEventListener('lostpointercapture', () => (drag = null))
    for (let b of document.querySelectorAll('#touch button')) {
      if (b === slow) continue
      b.onpointerdown = (e) => {
        b.setPointerCapture(e.pointerId)
        keys.add(b.dataset.k)
      }
      b.onlostpointercapture = b.onpointerup = b.onpointercancel = () => keys.delete(b.dataset.k)
      b.oncontextmenu = (e) => e.preventDefault()
    }
    window.addEventListener('keydown', (e) => {
      if (!simulation || e.repeat || $('manual').open) return
      if (e.code === 'KeyH') openGuide()
      if (e.code === 'KeyR') beginRun()
      if (e.code === 'KeyC') changeCamera()
      if (e.code === 'KeyI') minimal = !minimal
      if (e.code === 'KeyL') $('headlights').click()
      if (e.code === 'KeyB') {
        flash = !flash
        lights()
      }
      if (e.code === 'KeyF') centre()
    })
  }
  function renderRun(dt) {
    let input = {
      gas: held('KeyW') - held('KeyS'),
      wheel: held('KeyD') - held('KeyA'),
      brake: held('Space'),
      creep: held('ShiftLeft') || held('ShiftRight') || (touch.matches && slow.ariaPressed === 'true'),
      up: held('KeyE') - held('KeyQ'),
      roll: held('KeyX') - held('KeyZ'),
    }
    accumulator += dt
    while (accumulator >= stepTime) {
      simulation.step(input)
      accumulator -= stepTime
      simTime += stepTime
    }
    const a = simulation.state
    truck.position.set(a.x, 0, a.z)
    truck.rotation.y = a.yaw
    rig.set({
      height: a.height,
      tilt: a.tilt,
      steer: a.steer,
      distance: a.distance,
      throttle: abs(input.gas),
      brake: input.brake,
      inching: input.creep,
      liftLever: input.up,
      tiltLever: input.roll,
      beacon: flash ? simTime * 8 : 0,
    })
    for (let [i, key] of ['Front_L', 'Front_R', 'Rear_L', 'Rear_R'].entries()) {
      truck.getObjectByName(key + '_Wheel').rotation.z = a.wheels[i]
      if (i >= 2) {
        let t = Math.tan((a.steer * PI) / 180)
        truck.getObjectByName(key + '_Knuckle').rotation.y = Math.atan(
          t / (1 - ((i === 3 ? 1 : -1) * 0.457 * t) / 1.64),
        )
      }
    }
    for (let l of simulation.loads) {
      l.mesh.position.copy(l.b.translation())
      l.mesh.quaternion.copy(l.b.rotation())
      l.footprint.position.set(l.mesh.position.x, 0.003, l.mesh.position.z)
      l.footprint.visible = l.mesh.position.y < 0.08
    }
    const az = a.yaw + lookAz + (held('KeyV') ? PI : 0),
      el = lookPitch + a.acc * 0.003,
      dir = V(cos(az) * cos(el), sin(el), -sin(az) * cos(el))
    station.show(!chase)
    document.body.classList.toggle('inside', !chase)
    document.body.classList.toggle('focus', !chase && minimal)
    if (chase) {
      let pt = V(a.x + 0.57 * cos(a.yaw), 1.04 + 0.36 * a.height, a.z - 0.57 * sin(a.yaw))
      cam.position
        .copy(pt)
        .addScaledVector(
          dir,
          -simulation.clearance(pt, dir.clone().negate(), 5.4 + max(0, 1 - cam.aspect) * 3.3),
        )
      cam.position.y = max(1, cam.position.y)
      cam.position.x = clamp(cam.position.x, -11.3, 11.3)
      cam.position.z = clamp(cam.position.z, -8.6, 8.6)
      cam.lookAt(pt)
    } else {
      station.position(cam, a, dt, held, lookAz, lookPitch)
      station.paint(a, input, head, flash)
      station.updateMirrors(cam, simTime)
    }
    const display = (id, t) => {
      if ($(id).textContent !== t) $(id).textContent = t
    }
    display('hudBtn', minimal ? 'Show HUD' : 'Cab only')
    const rear = a.speed < -0.03 || input.gas < 0 || held('KeyV')
    $('rear').hidden = !rear
    if (rear) {
      const d = simulation.rearDistance()
      display('rear', 'REAR   ' + (d >= 3.99 ? '4+' : d.toFixed(1)) + ' m')
      $('rear').classList.toggle('close', d < 0.85)
    }
    display('gear', input.brake ? 'B' : abs(a.speed) < 0.035 ? 'N' : a.speed > 0 ? 'D' : 'R')
    display('km', (abs(a.speed) * 3.6).toFixed(1))
    display('high', a.height.toFixed(2) + ' m')
    display('tilted', Math.round(a.tilt) + '°')
    display('steering', Math.round(a.steer) + '°')
    display('weight', a.load ? a.load + ' kg' : '—')
    const p = simulation.loads[0].mesh.position
    let range = Math.hypot(8.13 - p.x, p.z)
    if (a.load === 235) carried = true
    let dx = (p.x - a.x) * cos(a.yaw) - (p.z - a.z) * sin(a.yaw) - 2.19,
      dz = (p.z - a.z) * cos(a.yaw) + (p.x - a.x) * sin(a.yaw)
    if (carried && !a.load && p.y < 0.012 && range < 0.46 && dx > 1.16) completed = true
    let phase = '01   /   PICKUP',
      msg =
        abs(dz) > 0.097
          ? 'Align with the middle pallet'
          : dx > 0.18
            ? (touch.matches ? 'Forward  ·  Approach  ' : 'Shift + W  ·  Approach  ') +
              dx.toFixed(1) +
              ' m'
            : touch.matches
              ? 'Brake  ·  Hold Lift'
              : 'Brake  ·  E to lift'
    if (a.load) {
      phase = '02   /   TRANSPORT'
      msg =
        a.load === 235
          ? range < 0.46
            ? touch.matches
              ? 'Brake  ·  Hold Down'
              : 'Brake  ·  Q to lower'
            : 'Green bay  ·  ' + range.toFixed(1) + ' m'
          : 'Carrying alternate load'
    } else if (carried && range < 0.46) {
      phase = '03   /   UNLOAD'
      msg = touch.matches ? 'Down  ·  Reverse until clear' : 'Q to lower  ·  S to reverse clear'
    }
    if (completed) {
      phase = 'DELIVERY COMPLETE'
      msg = 'Press Restart to try again'
    }
    $('alert').hidden = !a.contact
    if (a.contact) display('alert', 'Contact  ·  ' + a.contact + '  ·  Move away')
    display('phase', phase)
    display('goal', msg)
    dirty = true
  }
  function installFiles(download) {
    const f = $('files')
    $('library').onclick = () => {
      keys.clear()
      demo(false)
      f.showModal()
    }
    $('dismiss').onclick = () => f.close()
    const categories = [
      ['Forklift', [home, 'Titan_LOD1', 'Titan_LOD2', 'Titan_LOD3', 'Titan_Collision']],
      [
        'Loads and assembled yard',
        ['Titan_Freight', 'Titan_Liquid', 'Titan_Wood_pallet', 'Titan_Plastic_pallet', 'Titan_Yard'],
      ],
      ['Individual equipment', Object.keys(files.assets)],
    ]
    for (let [title, names] of categories) {
      const heading = document.createElement('small')
      heading.textContent = title.toUpperCase()
      $('filelist').append(heading)
      for (let name of names) {
        const item = document.createElement('section'),
          b = document.createElement('button')
        item.innerHTML =
          '<span>' +
          name.replaceAll('_', ' ') +
          '</span><em>' +
          (
            (raw[name]?.byteLength || files.assets[name]?.size || files.downloads[name].size) / 1e6
          ).toFixed(2) +
          ' MB</em>'
        b.innerText = '↓ GLB'
        b.title = 'Save ' + name
        b.onclick = async () => {
          b.disabled = true
          b.innerText = 'Loading…'
          try {
            const spec = files.downloads[name]
            if (files.assets[name] || spec?.copy.some(([, key]) => key)) await extras()
            const data = raw[name] || rebuild(await inflate(await fetchDownload(name)), spec, base, raw)
            signal.throwIfAborted()
            download(
              URL.createObjectURL(new Blob([data], { type: 'model/gltf-binary' })),
              (name === home ? 'Titan' : name) + '.glb',
            )
            b.innerText = '↓ GLB'
          } catch (e) {
            b.innerText = 'Retry'
            if (!signal.aborted) console.error(e)
          } finally {
            b.disabled = false
          }
        }
        item.append(b)
        $('filelist').append(item)
      }
    }
  }
  const course = outdoor()
  function makeYard() {
    const y = new T.Group()
    const bay = (name, x, z, rot = 0, h = 0) => {
      let el = models[name].clone()
      el.position.set(x, h, z)
      el.rotation.set(0, rot, 0)
      y.add(el)
    }
    for (let prop of course.props) bay(...prop)
    const line = (x, z, w, d, c) => {
      let strip = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ color: c }))
      strip.rotation.x = -PI / 2
      strip.position.set(x, 0.0001, z)
      y.add(strip)
    }
    for (let i of [-1, 1]) line(0, 2.5 * i, 56, 0.067, 0xffb526)
    for (let j = -15; j <= 15; j++) line(j * 2, 1.79, 1, 0.04, 0xffffff)
    for (let s of [-1, 1]) {
      line(8.13 + s * 1.06, 0, 0.079, 2.19, 0x00864f)
      line(8.13, 1.06 * s, 2.19, 0.079, 0x00864f)
      for (let j = 0; j < 2; j++) {
        let wall = new T.Mesh(
          new T.BoxGeometry(j ? 24 : 0.2, 1.02, j ? 0.2 : 18),
          new T.MeshStandardMaterial({ color: 0x78858d }),
        )
        wall.position.set(j ? 0 : s * 12, 0.51, j ? s * 9 : 0)
        y.add(wall)
        let rail = new T.Mesh(
          new T.BoxGeometry(j ? 24 : 0.21, 0.091, j ? 0.21 : 18),
          new T.MeshStandardMaterial({ color: 0xffae12 }),
        )
        rail.position.copy(wall.position)
        rail.position.y = 0.973
        y.add(rail)
      }
    }
    return y
  }
  const yard = new T.Group(),
    grid = new T.GridHelper(160, 160, 0x8c9291, 0x949994)
  grid.material.transparent = true
  grid.material.opacity = 0.23
  grid.visible = false
  yard.visible = false
  scene.add(yard, grid)
  let parked = false,
    deep = true,
    timer,
    playing = null,
    spare = {},
    wasYard = false
  function note(s) {
    $('note').textContent = s
    $('note').hidden = false
    clearTimeout(timer)
    timer = setTimeout(() => ($('note').hidden = true), 2300)
  }
  function place() {
    if (!cargo) return
    if (!parked) {
      if (rig.state.height > 0.037 || abs(rig.state.tilt) > 0.15) {
        note('Lower the forks and centre the tilt first')
        return
      }
      scene.attach(cargo)
      cargo.position.y = 0
      parked = true
    } else {
      let v = rig.load.worldToLocal(cargo.getWorldPosition(V()))
      let a = cargo.getWorldQuaternion(new T.Quaternion()).angleTo(truck.quaternion)
      if (
        Math.hypot(v.x - (deep ? 0 : 0.095), v.z) > 0.085 ||
        a > 0.112 ||
        rig.state.height > 0.037 ||
        abs(rig.state.tilt) > 0.15
      ) {
        note('Align the forks and lower them into the pallet')
        return
      }
      rig.load.add(cargo)
      cargo.position.set(deep ? 0 : 0.095, -0.021, 0)
      cargo.quaternion.identity()
      parked = false
    }
    $('place').textContent = parked ? 'Pick up' : 'Set down'
    $('nudge').disabled = parked
    dirty = true
  }

  signal.addEventListener(
    'abort',
    () => {
      window.cancelAnimationFrame(frame)
      clearTimeout(timer)
      station?.dispose()
      simulation?.dispose()
      orbit.dispose()
      environment.dispose()
      sun.shadow.dispose()
      const resources = new Set([footprintShape])
      for (const obj of [scene, truck, yard, hall?.root, ...Object.values(models)]) {
        obj?.traverse((o) => {
          if (o.geometry) resources.add(o.geometry)
          if (o.material) {
            resources.add(o.material)
            for (const t of Object.values(o.material)) if (t?.isTexture) resources.add(t)
          }
        })
      }
      for (const res of resources) {
        res.dispose()
        if (res.isTexture) res.source?.data?.close?.()
      }
      r.dispose()
      r.forceContextLoss()
    },
    { once: true },
  )
  await init()
}
