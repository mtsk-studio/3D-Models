import { groundShadow } from './shadow.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const vec = () => new T.Vector3()
function free(root) {
  const owned = new Set()
  root.traverse((o) => {
    if (o.skeleton) owned.add(o.skeleton)
    if (!o.geometry || !o.material) return
    owned.add(o.geometry)
    for (const material of [].concat(o.material)) {
      owned.add(material)
      for (const value of Object.values(material)) if (value?.isTexture) owned.add(value)
    }
  })
  owned.forEach((resource) => {
    if (resource.isTexture) resource.source.data?.close?.()
    resource.dispose()
  })
}

// A GLB may bring its own full studio lighting in physical units.
// Keep the strongest local lights for ambience, normalized to our preview rig.
// The file offered for download is untouched.
function balanceLights(object, radius) {
  const lights = []
  object.traverseVisible((light) => {
    if (!light.isLight) return
    light.visible = false
    if ((light.isPointLight || light.isSpotLight) && light.intensity > 0) lights.push(light)
  })
  lights.sort((a, b) => b.intensity - a.intensity)
  if (!lights.length) return
  const gain = Math.min(1, (0.32 * radius * radius) / lights[0].intensity)
  for (const light of lights.slice(0, 5)) {
    light.intensity *= gain
    light.castShadow = false
    light.visible = true
  }
}

// Project the actual mesh into the opening camera basis. This avoids large
// empty borders around diagonal arms and tall props with a narrow silhouette.
function framing(object, angles, bounds, articulated) {
  const [az, el] = angles.map(T.MathUtils.degToRad)
  const normal = vec().setFromSphericalCoords(1, Math.PI / 2 - el, az)
  const x = vec()
    .crossVectors(new T.Vector3(0, 1, 0), normal)
    .normalize()
  const y = vec().crossVectors(normal, x)
  const toLocal = new T.Matrix4().makeBasis(x, y, normal).transpose()
  const p = vec(),
    frame = new T.Box3()
  object.updateMatrixWorld(true)
  let useBounds = false,
    total = 0
  const pointLimit = object.getObjectByName('Resolute') ? 800000 : 500000
  object.traverseVisible((node) => {
    if (!node.isMesh && !node.isLine && !node.isPoints) return
    node.castShadow = true
    node.receiveShadow = true
    total += node.geometry.attributes.position.count
    if (
      node.isInstancedMesh ||
      (node.isSkinnedMesh && !articulated) ||
      node.morphTargetInfluences?.length ||
      total > pointLimit
    )
      useBounds = true
  })
  // Store only the projected coordinates needed on resize, in a single fixed-size buffer.
  const points = new Float32Array((useBounds ? 8 : total) * 3)
  if (useBounds) {
    for (let i = 0; i < 8; i++) {
      p.set(
        i & 1 ? bounds.max.x : bounds.min.x,
        i & 2 ? bounds.max.y : bounds.min.y,
        i & 4 ? bounds.max.z : bounds.min.z,
      ).applyMatrix4(toLocal)
      frame.expandByPoint(p)
      p.toArray(points, i * 3)
    }
  } else {
    const matrix = new T.Matrix4()
    let offset = 0
    object.traverseVisible((node) => {
      if (!node.isMesh && !node.isLine && !node.isPoints) return
      matrix.multiplyMatrices(toLocal, node.matrixWorld)
      const positions = node.geometry.attributes.position
      for (let i = 0; i < positions.count; i++) {
        if (node.isSkinnedMesh) node.getVertexPosition(i, p)
        else p.fromBufferAttribute(positions, i)
        p.applyMatrix4(matrix)
        frame.expandByPoint(p)
        p.toArray(points, offset)
        offset += 3
      }
    })
  }
  if (frame.isEmpty()) throw new Error('No visible geometry')
  const middle = frame.getCenter(vec())
  const center = middle.clone().applyMatrix4(toLocal.transpose())
  function distance(tanX, tanY) {
    let d = 0
    for (let i = 0; i < points.length; i += 3) {
      d = Math.max(
        d,
        points[i + 2] -
          middle.z +
          Math.max(Math.abs(points[i] - middle.x) / tanX, Math.abs(points[i + 1] - middle.y) / tanY),
      )
    }
    return d
  }
  return { normal, center, distance, useBounds }
}

export function mount(
  container,
  source,
  angles,
  onInteract,
  onError,
  { capture = false, compression = [], attachRig } = {},
) {
  const canvas = document.createElement('canvas')
  canvas.tabIndex = 0
  canvas.setAttribute('role', 'img')
  canvas.setAttribute(
    'aria-label',
    'Interactive model. Arrow keys orbit, Shift and arrows pan, plus and minus zoom, Home resets.',
  )
  const options = { alpha: true, antialias: true, preserveDrawingBuffer: capture }
  const context = canvas.getContext('webgl2', options)
  if (!context) throw new Error('WebGL 2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, ...options })
  renderer.toneMapping = T.NeutralToneMapping
  renderer.toneMappingExposure = 1.02
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  container.replaceChildren(canvas)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(29, 1, 0.001, 30)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = false
  controls.rotateSpeed = 0.75
  controls.autoRotateSpeed = 1.3
  const controller = new AbortController()
  const signal = controller.signal
  const lines = new T.MeshBasicMaterial({ wireframe: true, color: 0x373558 })
  let rig,
    view = {},
    eye
  let frame,
    visible = false,
    closed = false,
    shadow,
    env,
    fit,
    priorDistance,
    last = 0

  // The session is the only owner of rendering and pending requests.
  function request() {
    if (!closed && visible && !frame) frame = requestAnimationFrame(draw)
  }
  function draw(time) {
    frame = 0
    if (closed || !visible) return
    const dt = Math.min(0.1, (time - last) / 1000)
    if (rig?.advance(dt)) request()
    if (controls.autoRotate) {
      controls.update(Math.min(0.05, dt))
      request()
    }
    last = time
    if (shadow) shadow.visible = !scene.overrideMaterial && camera.position.y > shadow.position.y
    if (eye) {
      eye.position.copy(view.eye)
      eye.quaternion.copy(camera.quaternion)
      eye.aspect = camera.aspect
      eye.fov = T.MathUtils.clamp((view.fov * controls.getDistance()) / priorDistance, 30, 115)
      eye.updateProjectionMatrix()
    }
    renderer.render(scene, eye || camera)
  }
  function resize() {
    const w = container.clientWidth,
      h = container.clientHeight
    if (!fit || !w || !h) return
    renderer.setSize(w, h)
    camera.aspect = w / h
    camera.fov = view.lens || 29
    const margin = capture ? 0 : Math.min(h * 0.24, 94)
    camera.setViewOffset(w, h, 0, margin * 0.4, w, h)
    const tangent = Math.tan(T.MathUtils.degToRad(camera.fov / 2))
    const d =
      view.distance ||
      (view.scale || 1) *
        fit.distance(
          tangent * camera.aspect * (capture ? 0.755 : 0.82),
          tangent * (1 - margin / h) * (capture ? 0.755 : 0.81),
        )
    controls.minDistance = d * (eye ? 30 / view.fov : 0.16)
    controls.maxDistance = d * (eye ? 115 / view.fov : 4)
    controls.target0.copy(view.center || fit.center)
    controls.position0
      .copy(view.normal || fit.normal)
      .normalize()
      .multiplyScalar(d)
      .add(controls.target0)
    if (priorDistance) {
      camera.position
        .sub(controls.target)
        .multiplyScalar(d / priorDistance)
        .add(controls.target)
      controls.update()
    } else controls.reset()
    priorDistance = d
    request()
  }
  const observer = new ResizeObserver(resize)
  function setView(next) {
    view = next
    eye = null
    if (view.eye) {
      eye = new T.PerspectiveCamera(view.fov, 1, 0.01, camera.far)
      eye.position.copy(view.eye)
    }
    controls.enablePan = !eye
    priorDistance = 0
    resize()
  }
  function zoom(scale) {
    controls.dollyIn(scale)
  }
  canvas.addEventListener(
    'webglcontextlost',
    () => {
      if (!closed) {
        visible = false
        onError()
      }
    },
    { signal },
  )
  canvas.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const direction = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[
        e.key
      ]
      if (direction) {
        const [a, b] = direction
        if (e.shiftKey) controls.pan(a * 25, b * 25)
        else if (a) controls.rotateLeft(a * 0.15)
        else controls.rotateUp(b * 0.15)
      } else if (['+', '='].includes(e.key)) zoom(0.81)
      else if (e.key === '-') zoom(1.24)
      else if (e.key === 'Home') controls.reset()
      else return
      e.preventDefault()
      onInteract()
    },
    { signal },
  )
  controls.addEventListener('start', onInteract)
  controls.addEventListener('change', request)
  async function load() {
    // Live views already have the streamed bytes. The thumbnail renderer uses a local URL.
    if (typeof source === 'string') {
      const response = await fetch(source, { signal })
      if (!response.ok) throw new Error('HTTP ' + response.status + ' for ' + source)
      source = await response.arrayBuffer()
    }
    const loader = new GLTFLoader()
    const release = compression.length
      ? (await import('./decoders.js')).configure(loader, renderer, compression)
      : null
    let object, animations, assets
    try {
      const gltf = await loader.parseAsync(source, '')
      object = gltf.scene
      animations = gltf.animations
      if (attachRig?.assets) assets = await attachRig.assets(gltf)
    } finally {
      source = null
      release?.()
    }
    if (closed) {
      free(object)
      return
    }
    scene.add(object)
    object.updateMatrixWorld(true)
    const bounds = new T.Box3().setFromObject(object, true)
    const radius = bounds.getSize(vec()).length() * 0.5
    camera.near = radius * 0.003
    camera.far = radius * 60
    if (!Number.isFinite(radius) || !radius) throw Error('No visible geometry')
    balanceLights(object, radius)
    const explorer = object.name === 'PIP_01' && object.getObjectByName('Chassis')?.isBone
    const articulated = explorer || !!object.getObjectByName('Aegis_Root')
    fit = framing(object, angles, bounds, articulated)
    const studio = new RoomEnvironment()
    const pmrem = new T.PMREMGenerator(renderer)
    try {
      env = pmrem.fromScene(studio, 0.03, 0.1, 100, { size: 128 })
      scene.environment = env.texture
      scene.environmentIntensity = 0.63
    } finally {
      studio.dispose()
      pmrem.dispose()
    }
    scene.add(new T.HemisphereLight(0xfff8f3, 0xfff5f8, 0.7))
    const key = new T.DirectionalLight(0xfff6ec, 2.05)
    key.position.copy(fit.center).addScaledVector(new T.Vector3(-2, 4, 2.7), radius)
    key.target.position.copy(fit.center)
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    key.shadow.radius = 5
    key.shadow.bias = -0.00015
    key.shadow.normalBias = radius * 0.004
    const extent = radius * 1.8
    Object.assign(key.shadow.camera, {
      left: -extent,
      right: extent,
      top: extent,
      bottom: -extent,
      near: radius,
      far: radius * 12,
    })
    key.shadow.camera.updateProjectionMatrix()
    scene.add(key, key.target)
    const rim = new T.DirectionalLight(0xf2f6ff, 1.37)
    rim.position.set(1, 1, -1.5)
    scene.add(rim)
    if (explorer || object.name === 'Midnight_Express_407') {
      // Moving parts and removable scenery need a live shadow instead of a baked silhouette.
      shadow = new T.Mesh(
        new T.PlaneGeometry(radius * 6, radius * 6),
        new T.ShadowMaterial({ opacity: 0.14, color: 0x202036, depthWrite: false }),
      )
      shadow.rotation.x = -Math.PI / 2
      shadow.position.y = bounds.min.y - 0.001
      shadow.receiveShadow = true
      scene.add(shadow)
    } else if (!fit.useBounds && !articulated) {
      shadow = groundShadow(object, bounds, radius)
      scene.add(shadow)
    }
    renderer.shadowMap.needsUpdate = true
    if (attachRig) {
      rig = attachRig({
        object,
        animations,
        assets,
        camera,
        activeCamera: () => eye || camera,
        renderer,
        signal,
        setView,
        request,
        free,
        onInteract,
      })
    }
    resize()
    observer.observe(container)
    visible = true
    draw(performance.now())
    if (capture) return object
  }
  return {
    ready: load(),
    zoom,
    spin(active) {
      controls.autoRotate = active
      request()
    },
    reset() {
      controls.reset()
      request()
    },
    wireframe(active) {
      scene.overrideMaterial = active ? lines : null
      request()
    },
    dispose() {
      if (closed) return
      closed = true
      controller.abort()
      rig?.dispose()
      observer.disconnect()
      cancelAnimationFrame(frame)
      controls.removeEventListener('change', request)
      controls.removeEventListener('start', onInteract)
      controls.dispose()
      scene.traverse((o) => o.shadow?.dispose())
      free(scene)
      lines.dispose()
      env?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
