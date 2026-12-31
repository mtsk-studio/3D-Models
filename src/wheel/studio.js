import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paint } from '../loading.js'
import { axles, diameter, phaseAngle } from './dynamics.js'
import { explodedView } from './explode.js'
import { shutter, shutterBuffers } from './shutter.js'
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

// Both sets were authored in the axle basis. For translation-only parts
// write into the final typed arrays directly, without a second geometry
// clone and index conversion for each bolt, tread block or cooling vane.
function joinRigid(objects, center) {
  let vertices = 0,
    indices = 0
  for (const o of objects) {
    const m = o.matrixWorld.elements
    if (
      m[0] !== 1 ||
      m[5] !== 1 ||
      m[10] !== 1 ||
      m[1] ||
      m[2] ||
      m[4] ||
      m[6] ||
      m[8] ||
      m[9] ||
      !o.geometry.index
    )
      return null
    vertices += o.geometry.attributes.position.count
    indices += o.geometry.index.count
  }
  const combined = new T.BufferGeometry()
  const template = objects[0].geometry.attributes
  const index = vertices >= 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
  for (const [name, a] of Object.entries(template)) {
    if (a.isInterleavedBufferAttribute) return null
    combined.setAttribute(
      name,
      new T.BufferAttribute(new a.array.constructor(vertices * a.itemSize), a.itemSize, a.normalized),
    )
  }
  let base = 0,
    offset = 0
  const px = combined.attributes.position.array
  for (const { geometry: g, matrixWorld } of objects) {
    const ix = g.index.array
    for (let i = 0; i < ix.length; i++) index[offset++] = base + ix[i]
    for (const [name, attr] of Object.entries(g.attributes)) {
      const dest = combined.attributes[name]
      if (
        attr.itemSize !== dest.itemSize ||
        attr.normalized !== dest.normalized ||
        attr.array.constructor !== dest.array.constructor
      )
        return null
      if (name !== 'position') dest.array.set(attr.array, base * attr.itemSize)
    }
    const a = g.attributes.position.array,
      m = matrixWorld.elements
    const x = m[12] - center.x,
      y = m[13] - center.y,
      z = m[14] - center.z
    let j = base * 3
    for (let i = 0; i < a.length; i += 3) {
      px[j++] = a[i] + x
      px[j++] = a[i + 1] + y
      px[j++] = a[i + 2] + z
    }
    base += g.attributes.position.count
  }
  combined.setIndex(new T.BufferAttribute(index, 1))
  // Match BufferGeometry.applyMatrix4's normalization even for unit transforms.
  combined.attributes.normal?.applyNormalMatrix(new T.Matrix3())
  combined.attributes.tangent?.transformDirection(new T.Matrix4())
  return combined
}

// Rigid sets share one draw per finish on the test stand. The inspector
// traverses the original separate objects, including hidden tire layers.
function batch(items, scene, shutter, center) {
  const packets = new Map()
  const transform = new T.Matrix4()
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
      packets.get(id).geos.push(o)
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
    let combined = joinRigid(geos, center)
    if (!combined) {
      const transformed = geos.map((o) => {
        transform.makeTranslation(-center.x, -center.y, -center.z).multiply(o.matrixWorld)
        return o.geometry.clone().applyMatrix4(transform)
      })
      combined = mergeGeometries(transformed)
      if (!combined) throw Error('Unable to batch ' + material.name)
      for (const geo of transformed) geo.dispose()
    }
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
      rotator.rotation.z = phaseAngle(turns)
      for (const { mesh, stroke } of moving) mesh.position.z = stroke * brake
    },
  }
}

// A single canvas, lighting map and context serve both resident axle rigs.
export async function createStage(host, signal) {
  const hdr = await fetch(studioUrl, { signal })
  if (!hdr.ok) throw Error('Studio lighting unavailable')
  const lightmap = new HDRLoader().parse(await hdr.arrayBuffer())
  signal.throwIfAborted()
  const r = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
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
  r.toneMapping = T.ACESFilmicToneMapping
  r.toneMappingExposure = 1.105
  r.localClippingEnabled = true
  r.domElement.tabIndex = 0
  r.domElement.setAttribute('aria-label', 'Wheel. Drag to orbit, right drag to pan, scroll to zoom.')
  host.append(r.domElement)

  let disposed = false
  const sources = {},
    buffers = shutterBuffers()
  return {
    r,
    map,
    host,
    sources,
    buffers,
    dispose() {
      if (disposed) return
      disposed = true
      buffers.dispose()
      map.dispose()
      r.dispose()
      r.forceContextLoss()
      r.domElement.remove()
    },
  }
}

export async function createStudio(stage, data, signal, redraw, pick, progress, position, meta, images) {
  const { r, map, host, sources } = stage
  const spec = axles[position]
  const center = V(0, diameter(position) / 2, 0)
  const caliper = 'Stationary ' + spec.pistons + ' piston brake'
  const loader = new GLTFLoader()
  loader.register((parser) => ({
    name: 'SharedWheelTextures',
    async beforeRoot() {
      await Promise.all(
        [...images].map(async ([i, promise]) => {
          const bitmap = await promise
          if (!bitmap || signal.aborted) return
          const texture = new T.Texture(bitmap)
          texture.flipY = false
          texture.needsUpdate = true
          parser.sourceCache[i] = Promise.resolve(texture)
        }),
      )
      images.clear()
      // Only reuse image sources proven identical at build time. Three clones
      // the texture so each material keeps its own sampler and colour space.
      meta.sharedImages?.forEach((idx, i) => {
        if (idx >= 0 && sources[idx]) parser.sourceCache[i] = sources[idx]
      })
    },
  }))
  let gltf = await loader.parseAsync(data, '')
  data = null
  if (position === 'front') Object.assign(sources, gltf.parser.sourceCache)
  const model = gltf.scene
  if (signal.aborted) {
    release(model)
    signal.throwIfAborted()
  }
  if (position === 'rear') progress.stage(91, 'Organizing wheel parts…')
  await paint()
  if (signal.aborted) {
    release(model)
    signal.throwIfAborted()
  }
  const scene = new T.Scene()
  scene.add(model)
  const cam = new T.PerspectiveCamera(27, 1, 0.007, 16)
  cam.layers.enable(1)
  const controls = new OrbitControls(cam, r.domElement)
  const listeners = new AbortController()
  const exposure = shutter(r, scene, cam, center, position, stage.buffers)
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
    listeners.abort()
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
    const names = new Map(),
      parts = [],
      acts = {},
      owners = new Map()
    model.updateMatrixWorld(true)
    model.traverse((o) => {
      const idx = gltf.parser.associations.get(o)?.nodes
      if (idx != null) names.set(gltf.parser.json.nodes[idx].name, o)
    })
    const named = (s) =>
      names.get(spec.prefix + ' • ' + s) ??
      (s === 'Cooling channels' ? names.get('Disc   /   Cooling channels') : undefined)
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
          if (finish.name.includes('Inner barrel')) {
            finish.roughness = Math.max(0.42, finish.roughness)
            finish.envMapIntensity = 0.075
          }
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
    const collator = new Intl.Collator('en', { numeric: true })
    parts.sort((a, b) => collator.compare(a.label, b.label))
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
      ['Disc bell', 'Disc bell'],
      ['Friction faces', 'Friction faces'],
      ['Hub and bearing', 'Hub'],
      ['Dust shield', 'Dust shield'],
      ['Caliper body', 'Caliper body'],
      ['Carrier fittings', 'Carrier fittings'],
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
      if (!['Roll', 'Steer'].includes(clip.name)) continue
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
    gltf = null
    const exploded = explodedView(named)
    let extent = exploded.bounds(parts, center)
    const stand = batch(parts, scene, exposure, center)
    // Both rigs use the same pair of occlusion channels as the mesh in
    // Blender. The caliper stays still while the wheel/spoke field rotates.
    const trackRotation = { value: new T.Vector2(1, 0) }
    const obstruction = { value: new T.Vector2(1, 1) }
    scene.traverse((o) => {
      const m = o.material
      if (!m?.aoMap || !m.name.includes('Carbon ceramic')) return
      m.customProgramCacheKey = () => 'chiron-friction-track'
      m.onBeforeCompile = (shader) => {
        shader.uniforms.trackRotation = trackRotation
        shader.uniforms.obstruction = obstruction
        shader.fragmentShader =
          'uniform vec2 trackRotation, obstruction;\n' +
          shader.fragmentShader.replace(
            '#include <aomap_fragment>',
            `
            vec2 uvTrack = vAoMapUv - .5;
            vec2 uvBody = mat2(trackRotation.x,-trackRotation.y,trackRotation.y,trackRotation.x)*uvTrack+.5;
            float spokeVisibility = texture2D(aoMap,vAoMapUv).r;
            float brakeVisibility = texture2D(aoMap,uvBody).g;
            float cavity = mix(1.,pow(max(.035,spokeVisibility),1.07),obstruction.x)
                        * mix(1.,pow(max(.03,brakeVisibility),1.68),obstruction.y);
            reflectedLight.indirectDiffuse *= cavity;
            reflectedLight.indirectSpecular *= cavity;
            reflectedLight.directDiffuse *= cavity;
            reflectedLight.directSpecular *= cavity;
          `,
          )
      }
    })
    let brakeVisible = true
    let testing = true,
      angle = 'Studio',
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
        spread = 0
      }
    }
    function details(turns, split) {
      acts.Roll.time = T.MathUtils.euclideanModulo(-turns, 1)
      exploded.pose(split)
      mixer.update(0)
      model.updateMatrixWorld(true)
    }
    function pose(turns, brake, split) {
      const phase = phaseAngle(turns)
      trackRotation.value.set(Math.cos(phase), Math.sin(phase))
      const seated = 1 - T.MathUtils.smoothstep(split, 0, 0.19)
      obstruction.value.set(
        (testing ? stand.wheel.visible : visible === parts) ? seated : 0,
        testing || brakeVisible ? seated : 0,
      )
      if (testing) {
        stand.pose(turns, brake)
        return
      }
      details(turns, split)
      if (focus && !split) {
        const next = focus.o.localToWorld(focus.local.clone()),
          delta = next.clone().sub(focus.center)
        cam.position.add(delta)
        controls.target.add(delta)
        focus.center.copy(next)
      }
    }
    function isolate(value) {
      cut(value === 'section')
      spread = 0
      focus = null
      visible = typeof value === 'string' ? members(value) : [value]
      extent = value === 'section' ? null : exploded.bounds(visible, center)
      brakeVisible = value === 'all' || value === 'brakes'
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
      const point = focus ? focus.center.clone() : center.clone()
      const span = focus
        ? focus.size * 1.36
        : angle === 'Brake'
          ? 0.61
          : position === 'rear'
            ? 0.89
            : 0.827
      const direction = V(...angles[angle])
      if (spread && extent) {
        point.addScaledVector(extent.delta, spread)
        if (angle === 'Studio') direction.lerp(V(-1, 0.225, 0.31), Math.min(1, Math.sqrt(spread) * 1.42))
      }
      direction.normalize()
      const length = (extent?.width || 0) * spread
      const rise = (extent?.height || 0) * spread
      const width = span + length * Math.hypot(direction.x, direction.y) * 0.96
      const height = span + rise + length * Math.abs(direction.y * direction.z)
      const dist =
        Math.max(height, width / (cam.aspect * 0.955)) / (2 * Math.tan((cam.fov * Math.PI) / 360)) +
        length * Math.abs(direction.z) * 0.5
      controls.target.copy(point)
      cam.near = span < 0.1 ? 0.00012 : 0.003
      cam.far = Math.max(18, dist * 2)
      controls.minDistance = span < 0.1 ? 0.002 : 0.036
      controls.maxDistance = Math.max(5, dist * 1.2)
      cam.position.copy(direction.multiplyScalar(dist)).add(point)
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
      if (dead || !controls.enabled || !host.clientWidth || !host.clientHeight) return
      const w = host.clientWidth,
        h = host.clientHeight
      const ratio = Math.min(devicePixelRatio, 1.8, Math.sqrt(2400000 / (w * h)))
      if (r.domElement.width !== Math.floor(w * ratio) || r.domElement.height !== Math.floor(h * ratio))
        r.setDrawingBufferSize(w, h, ratio)
      cam.aspect = w / h
      aim(angle)
    }
    function identify(e) {
      if (!controls.enabled) return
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
    const events = { signal: listeners.signal }
    r.domElement.addEventListener('dblclick', identify, events)
    let tap
    r.domElement.addEventListener(
      'pointerdown',
      (e) => {
        if (controls.enabled) tap = [e.clientX, e.clientY]
      },
      events,
    )
    r.domElement.addEventListener(
      'pointerup',
      (e) => {
        if (
          !testing &&
          e.pointerType === 'touch' &&
          tap &&
          Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) < 5
        )
          identify(e)
      },
      events,
    )
    controls.addEventListener('change', redraw)
    observer = new ResizeObserver(resize)
    observer.observe(host)
    resize()
    if (position === 'rear') progress.stage(97, 'Lighting the wheels…')
    await paint()
    signal.throwIfAborted()
    await r.compileAsync(scene, cam)
    signal.throwIfAborted()
    exposure.draw(0, false)
    controls.enabled = false
    return {
      enable(on) {
        controls.enabled = on
        tap = null
        if (on) resize()
      },
      canExplode() {
        return !!extent
      },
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
      render(rpm, dt) {
        exposure.draw(rpm, angle === 'Brake', dt)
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
