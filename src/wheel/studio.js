import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paint } from '../loading.js'
import { axles, diameter } from './dynamics.js'
import { shutter } from './shutter.js'
import studioUrl from './studio.hdr?url'

const V = (...a) => new T.Vector3(...a)
const angles = {
  Studio: [-0.53, 0.21, 1],
  Face: [0, 0, 1],
  Tread: [-1, 0.24, 0.17],
  Back: [0.39, 0.18, -1],
  Brake: [0.39, 0.22, 1],
}
const tidy = (s) =>
  s
    .replace(/Ball (\d)\.(\d+)/, 'Ball $1 · $2')
    .replace(/\s+\/\s+/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.0*(\d+)$/, (_, i) => ' #' + (+i + 1))
function release(scene) {
  const materials = new Set(),
    textures = new Set(),
    geometries = new Set()
  scene.traverse((o) => {
    if (!o.isMesh) return
    geometries.add(o.geometry)
    for (const m of [o.material].flat()) materials.add(m)
  })
  for (const m of materials) {
    for (const t of Object.values(m)) if (t?.isTexture) textures.add(t)
    m.dispose()
  }
  for (const tex of textures) {
    tex.dispose()
    tex.image?.close?.()
  }
  for (const geo of geometries) geo.dispose()
}

// Rigid sets share one draw per finish on the test stand. The inspector
// traverses the original separate objects, including hidden tire layers.
function batch(items, scene, shutter, center) {
  const packets = new Map()
  for (const item of items) {
    if (item.buried) continue
    for (const o of item.meshes) {
      const id = [
        item.family,
        item.face,
        item.stroke,
        o.material.uuid,
        Object.keys(o.geometry.attributes).sort().join(' '),
      ].join('/')
      if (!packets.has(id))
        packets.set(id, {
          family: item.family,
          face: item.face,
          stroke: item.stroke,
          material: o.material,
          geos: [],
        })
      const geo = o.geometry.clone()
      geo.applyMatrix4(o.matrixWorld).translate(-center.x, -center.y, -center.z)
      packets.get(id).geos.push(geo)
    }
  }
  const group = new T.Group()
  group.position.copy(center)
  scene.add(group)
  const rotator = new T.Group()
  group.add(rotator)
  const wheel = new T.Group()
  rotator.add(wheel)
  const moving = []
  for (const packet of packets.values()) {
    const { family, stroke, geos, material } = packet
    const combined = geos.length === 1 ? geos[0] : mergeGeometries(geos)
    if (!combined) throw Error('Unable to batch ' + material.name)
    if (geos.length > 1) for (const g of geos) g.dispose()
    const mesh = new T.Mesh(combined, material.clone())
    if (packet.face) mesh.layers.set(1)
    if (family === 'fixed') shutter.fixed(mesh.material)
    if (stroke) moving.push({ mesh, stroke })
    const target = family === 'road' ? wheel : family === 'rotor' ? rotator : group
    target.add(mesh)
    geos.length = 0
  }
  return {
    group,
    wheel,
    rotator,
    pose(turns, brake) {
      rotator.rotation.z = turns * 2 * Math.PI
      for (const { mesh, stroke } of moving) mesh.position.z = stroke * brake
    },
  }
}

export async function createStudio(host, data, signal, redraw, pick, progress, position = 'front') {
  const spec = axles[position]
  const center = V(0, diameter(position) / 2, 0)
  const caliper = 'Stationary ' + spec.pistons + ' piston brake'
  const hdr = await fetch(studioUrl, { signal })
  if (!hdr.ok) throw Error('Studio lighting unavailable')
  const lightmap = new HDRLoader().parse(await hdr.arrayBuffer())
  signal.throwIfAborted()
  const gltf = await new GLTFLoader().parseAsync(data, '')
  const model = gltf.scene
  if (signal.aborted) {
    release(model)
    signal.throwIfAborted()
  }
  progress.stage(94, 'Organizing parts…')
  await paint()
  if (signal.aborted) {
    release(model)
    signal.throwIfAborted()
  }
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  const scene = new T.Scene()
  scene.add(model)
  const cam = new T.PerspectiveCamera(27, 1, 0.007, 16)
  cam.layers.enable(1)
  const controls = new OrbitControls(cam, r.domElement)
  const exposure = shutter(r, scene, cam, center, position)
  const env = new T.DataTexture(
    lightmap.data,
    lightmap.width,
    lightmap.height,
    T.RGBAFormat,
    lightmap.type,
  )
  env.colorSpace = T.LinearSRGBColorSpace
  env.flipY = true
  env.mapping = T.EquirectangularReflectionMapping
  env.needsUpdate = true
  env.magFilter = env.minFilter = T.LinearFilter
  const pm = new T.PMREMGenerator(r)
  const map = pm.fromEquirectangular(env)
  env.dispose()
  pm.dispose()
  const mixer = new T.AnimationMixer(model)
  let observer,
    dead = false
  function dispose() {
    if (dead) return
    dead = true
    observer?.disconnect()
    controls.dispose()
    exposure.dispose()
    mixer.stopAllAction()
    mixer.uncacheRoot(model)
    release(scene)
    map.dispose()
    r.dispose()
    r.forceContextLoss()
    r.domElement.remove()
  }
  try {
    scene.environment = map.texture
    scene.environmentIntensity = 0.83
    scene.environmentRotation.y = 0.872
    const lamp = (x, y, z, l, c) => {
      const a = new T.DirectionalLight(c, l)
      a.position.set(x, y, z)
      a.layers.enable(1)
      scene.add(a)
    }
    lamp(-2, 4, 3, 1.27, 0xfffbf6)
    lamp(2, 3, -1.5, 1.15, 0xd0e5ff)
    lamp(3, 0.4, 1.6, 0.58, 0xf3f9ff)
    r.toneMapping = T.ACESFilmicToneMapping
    r.toneMappingExposure = 1.105
    r.localClippingEnabled = true
    r.domElement.tabIndex = 0
    r.domElement.setAttribute('aria-label', 'Wheel. Drag to orbit, right drag to pan, scroll to zoom.')
    host.append(r.domElement)
    const names = new Map(),
      parts = [],
      acts = {},
      owners = new Map()
    model.updateMatrixWorld(true)
    model.traverse((o) => {
      const idx = gltf.parser.associations.get(o)?.nodes
      if (idx != null) names.set(gltf.parser.json.nodes[idx].name, o)
    })
    const named = (s) => names.get(spec.prefix + ' • ' + s)
    const ancestor = (o, p) => {
      for (; o; o = o.parent) if (o === p) return true
      return false
    }
    const wheel = named('Road wheel'),
      axle = named('Rotation'),
      tire = named('Michelin tire')
    const internals = [
      'Bead cores',
      'Inner liner',
      'Radial textile ply',
      'Reinforced belts',
      'Cage 1',
      'Cage 2',
    ].map(named)
    const cal = named(caliper)
    if (!wheel || !axle || !cal || !tire || Math.abs(axle.getWorldPosition(V()).y - center.y) > 0.0001)
      throw Error('Unexpected wheel rig or axle center')
    const brakeClip = gltf.parser.json.animations.find((clip) => clip.name === 'Brake')
    const strokes = new Map()
    for (const c of brakeClip.channels) {
      const sampler = brakeClip.samplers[c.sampler]
      const track = await gltf.parser.getDependency('accessor', sampler.output)
      strokes.set(
        gltf.parser.json.nodes[c.target.node].name,
        track.getZ(track.count - 1) - track.getZ(0),
      )
    }
    for (const [name, o] of names) {
      const i = gltf.parser.associations.get(o)?.nodes
      if (gltf.parser.json.nodes[i]?.mesh == null) continue
      const meshes = []
      o.traverse((m) => {
        if (m.isMesh) meshes.push(m)
      })
      const family = ancestor(o, wheel) ? 'road' : ancestor(o, axle) ? 'rotor' : 'fixed'
      const label = tidy(name)
      const chain = []
      for (let p = o.parent; p; p = p.parent) chain.push(p.name.replaceAll('_', ' '))
      const face =
        family === 'road' &&
        (ancestor(o, named('Center cap')) ||
          ancestor(o, named('Bolt set')) ||
          /^(Blade|Branch|Root|Recess|Hub) +\//.test(name))
      for (const mesh of meshes) {
        // The deep barrel sees less of the room than the exposed machined lip.
        // Use a local reflection strength so the spokes keep their full contrast.
        if (name.startsWith('Rim   /') && /Inner barrel|Noir profond/.test(mesh.material.name)) {
          const finish = mesh.material.clone()
          finish.envMap = map.texture
          finish.envMapRotation.copy(scene.environmentRotation)
          finish.envMapIntensity = finish.name.includes('Inner barrel') ? 0.13 : 0.24
          mesh.material = finish
        }
      }
      const part = {
        o,
        meshes,
        name,
        label,
        family,
        face,
        key: (name + ' ' + label + ' ' + chain.join(' ')).toLowerCase(),
        stroke: strokes.get(name) || 0,
        buried: internals.some((g) => ancestor(o, g)),
      }
      parts.push(part)
      for (const m of meshes) owners.set(m, part)
    }
    parts.sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }))
    const filters = new Map([
      ['all', 'Full wheel'],
      ['section', 'Tire cutaway'],
      ['brakes', 'Brake & hub'],
    ])
    for (const [name, label] of [
      ['Michelin tire', 'Tire'],
      ['Forged face', 'Rim & spokes'],
      ['Center cap', 'EB center cap'],
      ['Bolt set', 'Lug bolts'],
      ['Trim weights', 'Balance weights'],
      ['Valve stem', 'Valve'],
      ['Pressure sender', 'Pressure sensor'],
      ['Rotating disc and hub', 'Rotor & hub'],
      ['Cooling channels', 'Cooling vanes'],
      [caliper, 'Caliper & guard'],
      ['Parking caliper', 'Parking brake'],
      ['Parking pads', 'Parking pads'],
      ['Parking actuator', 'Parking actuator'],
      ['Parking carrier', 'Parking carrier'],
      ['Brake pads', 'Pads'],
      ['Pistons', 'Pistons'],
      ['Hydraulic fittings', 'Brake lines'],
      ['Inboard drive', 'Drive flange'],
      ['CV boot', 'CV boot & shaft'],
      ['Ball joints', 'Ball joints'],
      ['Upright', 'Upright'],
      ['Wheel speed sensor', 'Speed sensor'],
      ['Bearing cartridge', 'Wheel bearing'],
      ['Cage 1', 'Bearing row 1'],
      ['Cage 2', 'Bearing row 2'],
      ['Bead cores', 'Bead cores'],
      ['Radial textile ply', 'Radial ply'],
      ['Reinforced belts', 'Belts & cords'],
      ['Inner liner', 'Inner liner'],
    ])
      if (named(name)) filters.set(name, label)
    function members(id) {
      if (id === 'all') return parts
      if (id === 'brakes') return parts.filter((p) => p.family !== 'road')
      const group = id === 'section' ? tire : named(id)
      return parts.filter((p) => ancestor(p.o, group))
    }
    for (const clip of gltf.animations) {
      const a = mixer.clipAction(clip)
      a.setLoop(T.LoopOnce, 1)
      a.clampWhenFinished = true
      a.play()
      a.paused = true
      a.time = clip.name === 'Steer' ? 0.5 : 0
      acts[clip.name] = a
    }
    mixer.update(0)
    model.updateMatrixWorld(true)
    const stand = batch(parts, scene, exposure, center)
    let testing = true,
      angle = 'Studio',
      selection = 'all',
      spread = 0,
      visible = parts,
      focus,
      clipped = new Map()
    model.visible = false
    function cut(enabled) {
      for (const [mesh, original] of clipped) {
        mesh.material.dispose()
        mesh.material = original
      }
      clipped.clear()
      if (!enabled) return
      for (const item of members('Michelin tire')) {
        let h = 0.055
        const key = item.key
        if (key.includes('bead cores')) h = key.includes('strand') ? 0.205 : 0.154
        if (key.includes('inner liner')) h = 1
        if (key.includes('radial textile'))
          h = key.includes('cushion') ? 0.227 : key.includes('loom') ? 0.273 : 0.3
        if (key.includes('reinforced belts'))
          h = key.includes('spiral')
            ? 0.116
            : (key.includes('primary') ? 0.207 : 0.167) - (key.includes('skim') ? 0 : 0.019)
        for (const o of item.meshes) {
          clipped.set(o, o.material)
          o.material = o.material.clone()
          o.material.clippingPlanes = [new T.Plane(V(-0.16, -1, 0).normalize(), center.y - 0.0055 + h)]
          o.material.side = T.DoubleSide
        }
      }
    }
    function mode(next) {
      testing = next === 'test'
      stand.group.visible = testing
      model.visible = !testing
      if (testing) {
        cut(false)
        focus = null
        selection = 'all'
        spread = 0
      }
    }
    function details(turns, split) {
      acts.Roll.time = T.MathUtils.euclideanModulo(-turns, 1)
      for (const n of ['Withdraw bolts', 'Remove badge', 'Remove wheel', 'Separate tire'])
        acts[n].time = split
      mixer.update(0)
      model.updateMatrixWorld(true)
    }
    function pose(turns, brake, split) {
      if (testing) {
        stand.pose(turns, brake)
        return
      }
      details(turns, split)
      if (focus) {
        const next = focus.o.localToWorld(focus.local.clone()),
          delta = next.clone().sub(focus.center)
        cam.position.add(delta)
        controls.target.add(delta)
        focus.center.copy(next)
      }
    }
    function isolate(value) {
      cut(value === 'section')
      selection = value
      spread = 0
      focus = null
      visible = typeof value === 'string' ? members(value) : [value]
      wheel.visible = true
      const on = new Set(visible)
      for (const part of parts) for (const m of part.meshes) m.visible = on.has(part)
      details(-acts.Roll.time, 0)
      if (value !== 'all' && value !== 'section' && value !== 'brakes') {
        const o = typeof value === 'string' ? named(value) : value.o
        const box = new T.Box3().setFromObject(o, true)
        const middle = box.getCenter(V())
        focus = {
          o,
          center: middle,
          local: o.worldToLocal(middle.clone()),
          size: Math.max(0.003, ...box.getSize(V()).toArray()),
        }
      }
    }
    function aim(view) {
      angle = view
      stand.wheel.visible = angle !== 'Brake'
      const point = focus ? focus.center : center.clone()
      if (!focus && spread) point.z += 0.492 * spread
      const span = focus
        ? focus.size * 1.36
        : (angle === 'Brake' ? 0.61 : position === 'rear' ? 0.89 : 0.827) + spread * 0.48
      const dist = span / (2 * Math.tan((cam.fov * Math.PI) / 360)) / Math.min(1, cam.aspect * 0.955)
      controls.target.copy(point)
      cam.near = span < 0.1 ? 0.00012 : 0.003
      cam.far = Math.max(18, dist * 2)
      controls.minDistance = span < 0.1 ? 0.002 : 0.036
      controls.maxDistance = Math.max(5, dist * 1.2)
      const direction = V(...angles[angle])
      if (spread && angle === 'Studio') direction.lerp(V(-1, 0.31, 0.265), Math.sqrt(spread))
      cam.position.copy(direction.normalize().multiplyScalar(dist)).add(point)
      cam.updateProjectionMatrix()
      controls.update()
      redraw()
      return view
    }
    function aimGroup(id) {
      if (id === 'brakes') return aim('Brake')
      const p = typeof id === 'string' ? named(id) : id.o
      const rear =
        p &&
        ((!ancestor(p, axle) && !ancestor(p, cal)) ||
          ancestor(p, named('CV boot')) ||
          ancestor(p, named('Inboard drive')) ||
          ancestor(p, named('Hydraulic fittings')) ||
          ancestor(p, named('Parking actuator')))
      return aim(rear ? 'Back' : 'Studio')
    }
    function resize() {
      if (dead || !host.clientWidth || !host.clientHeight) return
      const w = host.clientWidth,
        h = host.clientHeight
      r.setPixelRatio(Math.min(devicePixelRatio, 1.8, Math.sqrt(2400000 / (w * h))))
      r.setSize(w, h, false)
      cam.aspect = w / h
      aim(angle)
    }
    function identify(e) {
      const b = r.domElement.getBoundingClientRect(),
        ray = new T.Raycaster()
      ray.setFromCamera(
        new T.Vector2(
          (2 * (e.clientX - b.left)) / b.width - 1,
          1 - (2 * (e.clientY - b.top)) / b.height,
        ),
        cam,
      )
      let candidates = visible
      if (testing) {
        details(stand.rotator.rotation.z / (2 * Math.PI), 0)
        candidates = parts.filter((p) => !p.buried && (angle !== 'Brake' || p.family !== 'road'))
      }
      const hit = ray
        .intersectObjects(
          candidates.flatMap((x) => x.meshes),
          false,
        )
        .find((h) => !h.object.material.clippingPlanes?.some((p) => p.distanceToPoint(h.point) < 0))
      if (hit) pick(owners.get(hit.object))
    }
    r.domElement.ondblclick = identify
    let tap
    r.domElement.addEventListener('pointerdown', (e) => {
      tap = [e.clientX, e.clientY]
    })
    r.domElement.addEventListener('pointerup', (e) => {
      if (
        !testing &&
        e.pointerType === 'touch' &&
        tap &&
        Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 5
      )
        identify(e)
    })
    controls.addEventListener('change', redraw)
    observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    progress.stage(97, 'Lighting the wheel…')
    await paint()
    signal.throwIfAborted()
    await r.compileAsync(scene, cam)
    signal.throwIfAborted()
    exposure.draw(0, false)
    return {
      mode,
      pose,
      resize,
      isolate,
      aim,
      aimGroup,
      groups: filters,
      parts: members,
      explode(value) {
        spread = value
        aim('Studio')
      },
      render(rpm) {
        exposure.draw(rpm, angle === 'Brake')
      },
      dispose() {
        cut(false)
        dispose()
      },
    }
  } catch (e) {
    dispose()
    throw e
  }
}
