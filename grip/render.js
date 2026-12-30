import * as T from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
export function studio(canvas) {
  let scene = new T.Scene(),
    camera = new T.PerspectiveCamera(33, 1, 0.004, 8)
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'high-performance',
  })
  let env = new RoomEnvironment(),
    pm = new T.PMREMGenerator(renderer)
  scene.environment = pm.fromScene(env, 0.04).texture
  scene.environmentIntensity = 0.41
  env.dispose()
  pm.dispose()
  camera.up.set(0, 0, -1)
  let controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.156
  controls.minDistance = 0.09
  controls.maxDistance = 2.6
  controls.zoomSpeed = 0.81
  controls.panSpeed = 0.75
  let hemi = new T.HemisphereLight(0xfff5ed, 0xffcfb9, 0.5)
  scene.add(hemi)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  let lights = []
  for (let [x, y, z, i, col] of [
    [-3, 5, -1, 1.61, 0xffe9d6],
    [1, 2, 5, 0.72, 0xfff3ec],
    [2, 1, -4, 1.42, 0xc5e4ff],
    [-3, -1, 1, 0.45, 0xffddda],
  ]) {
    let l = new T.DirectionalLight(col, i)
    l.position.set(x, y, z)
    scene.add(l)
    if (!lights.length) {
      l.castShadow = true
      const sh = l.shadow,
        N = matchMedia('(pointer:coarse)').matches ? 1024 : 2048
      sh.mapSize.set(N, N)
      Object.assign(sh.camera, {
        left: -0.425,
        right: 0.425,
        top: 0.426,
        bottom: -0.426,
        near: 4.9,
        far: 7.1,
      })
      sh.camera.updateProjectionMatrix()
      sh.radius = 2.8
      sh.normalBias = 0.00054
      sh.bias = -0.000066
      sh.intensity = 0.83
    }
    lights.push(l)
  }
  function resize() {
    let w = canvas.clientWidth,
      h = canvas.clientHeight
    renderer.setSize(w, h, false)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(2500000 / w / h)))
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  new ResizeObserver(resize).observe(canvas)
  resize()
  return { scene, camera, renderer, controls, lights, resize }
}
