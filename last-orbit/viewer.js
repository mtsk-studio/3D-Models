import { lightning } from './lightning.js'
import { sound } from './audio.js'
import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { forge } from './forge.js'
import { studio, effects } from './light.js'
const $ = (s) => document.querySelector(s)
const notify = (msg) => {
  if (parent !== window) parent.postMessage('last-orbit:' + msg, location.origin)
}
try {
  start()
} catch (e) {
  $('#error').textContent = 'Unable to open Last Orbit. Check that WebGL 2 is enabled. ' + e.message
  notify('error')
  console.error(e)
}
function start() {
  const renderer = new T.WebGLRenderer({
    alpha: true,
    antialias: false,
    powerPreference: 'high-performance',
  })
  const encoded = $('#modelBytes')
  if (encoded) {
    $('#saveGLB').hidden = false
    $('#saveGLB').onclick = () => {
      const data = atob(encoded.textContent)
      const bytes = new Uint8Array(data.length)
      for (let i = 0; i < bytes.length; i++) bytes[i] = data.charCodeAt(i)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'model/gltf-binary' }))
      a.download = 'Last Orbit.glb'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 30000)
    }
  }
  const audio = sound($('#audio'))
  const canvas = renderer.domElement
  document.body.append(canvas)
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(24, 1, 0.008, 30),
    screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2)
  const controls = new OrbitControls(camera, canvas)
  controls.minDistance = 0.26
  controls.maxDistance = 12
  controls.zoomToCursor = true
  controls.enableDamping = true
  controls.dampingFactor = 0.16
  const env = studio(renderer)
  scene.environment = env.texture
  scene.environmentIntensity = 0.72
  const object = forge(),
    { root, rings, line } = object,
    { U, pass, dust } = effects(object)
  const arcs = lightning()
  // Keep the discharge out of the framing bounds when the camera resets.
  arcs.mesh.scale.copy(root.scale)
  scene.add(root, arcs.mesh)
  root.add(dust)
  const key = new T.DirectionalLight(0xfff0de, 1.52),
    fill = new T.DirectionalLight(0xb9d4ff, 1.12),
    sun = new T.PointLight(0xff9030, 0.03, 0.6, 2)
  key.position.set(-1, 3, 2)
  fill.position.set(1, -2, 1)
  scene.add(key, fill, sun)
  const rt = new T.WebGLRenderTarget(1, 1, {
    samples: 4,
    type: renderer.extensions.has('EXT_color_buffer_float') ? T.HalfFloatType : T.UnsignedByteType,
  })
  U.tex.value = rt.texture
  let state = 1,
    paused = false,
    dirty = true,
    detail = false,
    clean = false,
    step = 0,
    burst = 0,
    age = 0,
    ready = false
  const states = ['Dormant', 'Awakened', 'Eclipse', 'Supernova']
  const icons = [
    '<circle cx="12" cy="12" r="7"/>',
    '<circle cx="12" cy="12" r="7"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3"/>',
    '<path d="M17 5a8.5 8.5 0 1 0 0 14A7.5 7.5 0 0 1 17 5Z"/>',
    '<path d="m12 1 2.4 8.6L23 12l-8.6 2.4L12 23l-2.4-8.6L1 12l8.6-2.4Z"/>',
  ]
  const buttons = states.map((name, i) => {
    const b = document.createElement('button')
    b.innerHTML = '<svg viewBox="0 0 24 24">' + icons[i] + '</svg>' + name
    b.onclick = () => setState(i)
    $('nav').append(b)
    return b
  })
  function setState(i) {
    state = i

    buttons.forEach((b, k) => b.setAttribute('aria-pressed', k === state))
    if (i === 3) {
      age = 0
      burst = 0
      U.heat.value = 0
    } else burst = 0
    if (paused) toggle()
    audio.select(i)
    dirty = true
  }
  function toggle() {
    paused = !paused
    audio.pause(paused)
    $('#pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause')
    $('#pause path').setAttribute('d', paused ? 'M8 5 19 12 8 19Z' : 'M8 5v14m8-14v14')
  }
  function reset(close = false) {
    detail = close
    const a = camera.aspect
    root.rotation.z = a > 1.14 ? Math.atan(0.89 / a) : Math.atan(1.08 / a)
    const bounds = new T.Box3().setFromObject(root, true)
    const size = bounds.getSize(new T.Vector3()),
      center = bounds.getCenter(new T.Vector3())
    let height = Math.max(
      size.x / (a * (a < 0.8 ? 0.83 : 0.924)),
      size.y / (clean ? 0.85 : Math.min(0.736, 1 - 185 / Math.max(innerHeight, 590))),
    )
    if (close === 'grip' || close === 'blade') {
      const grip = close === 'grip'
      root.rotation.z = a > 1.14 ? 0.32 : 0.94
      center.set(grip ? -0.367 : 0.677, 0, 0).applyQuaternion(root.quaternion)
      height = Math.max(grip ? 0.254 : 0.305, (grip ? 0.47 : 0.596) / a)
    } else if (close) {
      height = Math.max(0.55, 0.55 / a)
      center.set(0, 0, 0)
    }
    center.y -= height * (innerHeight < 540 && !clean ? 0 : 0.028)
    controls.target.copy(center)
    camera.position.copy(center)
    camera.position.z += height / (2 * Math.tan(Math.PI / 15))
    if (close === 'grip' || close === 'blade') {
      camera.position.y -= height * 0.37
      camera.position.x -= height * 0.46
    }
    controls.update()
    dirty = true
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    let ratio = Math.min(
      Math.max(1.32, devicePixelRatio),
      2,
      Math.sqrt(3500000 / (innerWidth * innerHeight)),
    )
    renderer.setPixelRatio(ratio)
    renderer.setSize(innerWidth, innerHeight)
    rt.setSize(canvas.width, canvas.height)
    U.aspect.value = camera.aspect
    reset(detail)
  }
  $('#home').onclick = () => reset()
  $('#focusCore').onclick = () => reset(detail !== true)
  $('#pause').onclick = toggle
  $('#exit').hidden = parent === window
  $('#exit').onclick = () => notify('exit')
  $('#full').hidden = !document.fullscreenEnabled
  $('#full').onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  if (matchMedia('(pointer: coarse)').matches)
    $('footer span').textContent = 'Drag to orbit  ·  Pinch to zoom  ·  Two fingers to pan'
  function keydown(e) {
    if (e.code === 'KeyM' && !e.repeat) $('#audio').click()
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey) return
    if (['1', '2', '3', '4'].includes(e.key)) setState(+e.key - 1)
    if (e.code === 'Space') {
      e.preventDefault()
      toggle()
    }
    if (e.code === 'KeyJ') reset(detail === 'grip' ? false : 'grip')
    if (e.code === 'KeyB') reset(detail === 'blade' ? false : 'blade')
    if (e.code === 'KeyG') reset(detail !== true)
    if (e.code === 'KeyR') reset()
    if (e.code === 'KeyH') {
      clean = !clean
      document.body.classList.toggle('clean', clean)
      reset(detail)
    }
    if (e.key === 'Escape' && !document.fullscreenElement) notify('exit')
  }
  addEventListener('keydown', keydown)
  addEventListener('resize', resize)
  controls.addEventListener('change', () => {
    dirty = true
  })
  setState(1)
  resize()
  let last = performance.now()
  function render(now) {
    const dt = T.MathUtils.clamp((now - last) / 1000, 0, 0.1)
    last = now
    controls.update()
    if (
      !dirty &&
      (paused || (state === 0 && U.wake.value === 0 && U.lens.value === 0 && U.heat.value === 0))
    )
      return
    dirty = false
    if (!paused) {
      const approach = (u, target, speed) => {
        u.value += T.MathUtils.clamp(target - u.value, -dt * speed, dt * speed)
      }
      approach(U.wake, state ? 1 : 0, 2)
      approach(U.lens, state > 1 ? 1 : 0, 1.6)
      if (state === 3) {
        age = audio.elapsed() ?? age + dt
        U.heat.value = T.MathUtils.smoothstep(age, 0.54, 1.92)
        burst = age > 0.65 && age < 2.15 ? (age - 0.65) / 1.5 : 0
      } else approach(U.heat, 0, 1.6)
      U.wave.value = burst
      U.time.value += dt
      if (state) step += dt * (0.17 + U.lens.value * 1.48 + U.heat.value * 1.05)
      rings.forEach((p, i) => (p.rotation.z = [-0.15, 1.1, 2.05][i] + step * [1, -0.77, 0.58][i]))
    }
    let wake = U.wake.value,
      hot = U.heat.value
    arcs.mesh.quaternion.copy(root.quaternion)
    arcs.update(state === 3, age, hot, rt.width, rt.height)
    U.contact.value.copy(arcs.contact)
    line.emissive
      .setHex(0xff9827)
      .multiplyScalar(wake * (0.61 + 0.11 * Math.sin(U.time.value * 2.3) - hot * 0.52))
    dust.visible = U.lens.value > 0.001
    sun.intensity = wake * (0.053 + hot * 0.095)
    camera.updateMatrixWorld()
    const p = new T.Vector3().project(camera),
      dist = camera.position.length()
    U.core.value.set(
      p.x * 0.5 + 0.5,
      p.y * 0.5 + 0.5,
      0.0475 / (2 * Math.tan(Math.PI / 15) * Math.sqrt(Math.max(0.001, dist * dist - 0.0475 ** 2))),
    )
    U.shadow.value = detail ? 0 : Math.min(1, dist / 2)
    renderer.setRenderTarget(rt)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(pass, screen)
    if (!ready) {
      ready = true
      notify('ready')
    }
  }
  if (import.meta.env.MODE === 'orbitcapture') {
    // Offline capture uses the production geometry, state machine and shaders.
    window.frame = (t, from, until) => {
      if (!clean) {
        clean = true
        document.body.classList.add('clean')
        reset()
      }
      if (t === 0) last = 0
      if (t >= from && state !== 3) setState(3)
      const u = T.MathUtils.smootherstep(t, 0, until),
        a = -0.23 + 0.58 * u
      const dist = 2.55 + 0.32 * Math.sin(Math.PI * u)
      controls.target.set(0.212, 0.108, 0)
      camera.position.set(
        0.212 + dist * Math.sin(a),
        0.108 + dist * (0.18 - 0.35 * u),
        dist * Math.cos(a),
      )
      dirty = true
      render(1000 * t)
      return canvas.toDataURL('image/jpeg', 0.965).split(',')[1]
    }
  } else renderer.setAnimationLoop(render)
  addEventListener(
    'pagehide',
    () => {
      renderer.setAnimationLoop(null)
      audio.dispose()
      controls.dispose()
      rt.dispose()
      env.dispose()
      for (let s of [scene, pass])
        s.traverse((o) => {
          o.geometry?.dispose()
          if (o.material) {
            o.material.map?.dispose()
            o.material.normalMap?.dispose()
            o.material.roughnessMap?.dispose()
            o.material.dispose()
          }
        })
      renderer.dispose()
      removeEventListener('resize', resize)
      removeEventListener('keydown', keydown)
    },
    { once: true },
  )
}
