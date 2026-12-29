import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const V = (...a) => new T.Vector3(...a),
  { sin, cos, abs, PI, min, max } = Math
const bound = (x, a, b) => min(b, max(a, x))
const charcoal = 0x202730,
  black = 0x101519,
  bronze = 0xd88c23,
  iron = 0x64707c
const amber = '#ffc351',
  ice = '#ecf9ff',
  green = '#60f2b1',
  red = '#ff6c53',
  gray = '#a3bfcc'
export function cabInstruments(truck, renderer, scene) {
  const root = new T.Group()
  root.name = 'Driver_station'
  truck.add(root)
  let mirrors = [],
    staticParts = []
  const visual = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.34, roughness: 0.52 })
  function finish(g, c, p, rot) {
    const vals = new Float32Array(g.attributes.position.count * 3),
      col = new T.Color(c)
    for (let i = 0; i < vals.length; i += 3) col.toArray(vals, i)
    g.setAttribute('color', new T.BufferAttribute(vals, 3))
    if (rot) g.applyQuaternion(rot)
    g.translate(...p.toArray())
    staticParts.push(g.index ? g.toNonIndexed() : g)
  }
  function box(c, p, w, h, d, b = 0.004, q) {
    finish(b ? new RoundedBoxGeometry(w, h, d, 1, b) : new T.BoxGeometry(w, h, d), c, p, q)
  }
  function rod(c, a, b, r) {
    let v = b.clone().sub(a)
    finish(
      new T.CylinderGeometry(r, r, v.length(), 12),
      c,
      a.clone().lerp(b, 0.5),
      new T.Quaternion().setFromUnitVectors(V(0, 1, 0), v.normalize()),
    )
  }
  function station(p, normal) {
    const q = new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(normal, V(), V(0, 1, 0)))
    function local(x, y, z) {
      return V(x, y, z).applyQuaternion(q).add(p)
    }
    return { q, local, block: (c, x, y, z, w, h, d, b) => box(c, local(x, y, z), w, h, d, b, q) }
  }
  function plane(w, h, local, q, map, depth = 0.001, unlit = true) {
    const o = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, toneMapped: !unlit }))
    o.quaternion.copy(q)
    o.position.copy(local(0, 0, depth))
    root.add(o)
    return o
  }
  function panel(p, n, w, h) {
    const { q, local, block } = station(p, n)
    block(charcoal, 0, 0, -0.033, w + 0.04, h + 0.042, 0.058, 0.014)
    block(black, 0, 0, -0.005, w + 0.025, h + 0.024, 0.008, 0.004)
    block(0x252d35, 0, h * 0.5 + 0.015, 0.007, w + 0.039, 0.01, 0.042, 0.004)
    for (let s of [-1, 1])
      for (let k of [-1, 1]) {
        let x = s * (w * 0.5 + 0.012),
          y = k * (h * 0.5 + 0.009)
        rod(iron, local(x, y, -0.003), local(x, y, 0.001), 0.0036)
        block(black, x, y, 0.0011, 0.004, 0.001, 0.001, 0)
      }
    let canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 432
    const tex = new T.CanvasTexture(canvas)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 4
    plane(w, h, local, q, tex)
    let ctx = canvas.getContext('2d')
    const rect = (x, y, w, h, color) => {
      ctx.fillStyle = color
      ctx.fillRect(x, y, w, h)
    }
    const text = (val, x, y, size, color = ice, align = 'left', font = 'Arial') => {
      ctx.textAlign = align
      ctx.font = 'bold ' + size + 'px ' + font
      ctx.fillStyle = color
      ctx.fillText(val, x, y)
    }
    const begin = () => {
      let g = ctx.createLinearGradient(0, 0, 140, 432)
      g.addColorStop(0, '#1d323d')
      g.addColorStop(1, '#050b12')
      rect(0, 0, 720, 432, g)
      rect(0, 0, 720, 7, amber)
      rect(22, 86, 676, 4, '#506775')
      tex.needsUpdate = true
    }
    return { text, rect, begin, ctx }
  }
  const left = panel(V(0.35, 1.467, -0.315), V(-1, 0.46, 0.45), 0.216, 0.13)
  const right = panel(V(0.365, 1.45, 0.318), V(-1, 0.47, -0.46), 0.22, 0.132)
  rod(black, V(0.45, 1.41, 0.326), V(0.641, 1.386, 0.484), 0.022)
  rod(iron, V(0.45, 1.41, 0.326), V(0.418, 1.42, 0.326), 0.021)
  for (let s of [-1, 1]) {
    const p = V(0.413, 1.787, 0.63 * s)
    const { q, local, block } = station(p, V(-1, -0.116, -0.326 * s))
    block(0x22292f, 0, 0, -0.03, 0.164, 0.232, 0.062, 0.021)
    block(0x0b1018, 0, 0, -0.003, 0.155, 0.22, 0.014, 0.007)
    rod(iron, local(0, 0.036, -0.048), V(0.505, 1.86, 0.63 * s), 0.012)
    const target = new T.WebGLRenderTarget(224, 320, { depthBuffer: true })
    let screen = plane(0.138, 0.202, local, q, target.texture, 0.005, false)
    screen.material.color.setHex(0xc8d9e4)
    const uv = screen.geometry.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i))
    const camera = new T.PerspectiveCamera(62, 0.69, 0.032, 65)
    mirrors.push({ camera, target, screen, s, p })

    rod(black, V(0.407, 1.251, 0.263 * s), V(0.57, 1.182, 0.07 * s), 0.012)
    box(black, V(0.407, 1.251, 0.265 * s), 0.058, 0.046, 0.082, 0.013)
    box(s < 0 ? bronze : iron, V(0.377, 1.251, 0.265 * s), 0.004, 0.012, 0.046, 0.002)
    for (let i = 0; i < 5; i++) box(iron, V(0.412, 1.23 + i * 0.009, 0.265 * s), 0.055, 0.002, 0.069, 0)
  }
  const statics = new T.Mesh(mergeGeometries(staticParts), visual)
  root.add(statics)
  const wheel = truck.getObjectByName('Steering')
  const trim = new T.Group()
  wheel.add(trim)
  function hub(r, y, h, col, x = 0, z = 0) {
    const m = new T.Mesh(
      new T.CylinderGeometry(r, r, h, r < 0.006 ? 6 : 32),
      new T.MeshStandardMaterial({ color: col, metalness: 0.39, roughness: 0.53 }),
    )
    m.position.set(x, y, z)
    trim.add(m)
  }
  hub(0.047, 0.024, 0.014, 0x606972)
  hub(0.039, 0.03, 0.015, 0x14191c)
  hub(0.023, 0.039, 0.005, 0xe39413)
  for (let i = 0; i < 6; i++)
    hub(0.003, 0.039, 0.003, 0x8d959b, 0.031 * cos((i * PI) / 3), 0.031 * sin((i * PI) / 3))
  const rim = new T.Mesh(
    new T.TorusGeometry(0.163, 0.019, 14, 60),
    new T.MeshStandardMaterial({ color: 0x161a1c, roughness: 0.68 }),
  )
  rim.rotation.x = PI / 2
  trim.add(rim)
  // The direction lamps follow the actual rear-steer command.

  const direction = []
  const body = truck.getObjectByName('Instrument_panel')
  const strip = new T.Mesh(
    new RoundedBoxGeometry(0.017, 0.099, 0.28, 1, 0.008),
    new T.MeshStandardMaterial({ color: 0x0d141b, roughness: 0.55 }),
  )
  strip.position.set(-0.093, 0.464, 0)
  body.add(strip)
  const leds = []
  for (let i = -4; i <= 4; i++) {
    const light = new T.Mesh(
      new T.BoxGeometry(0.004, 0.025, 0.021),
      new T.MeshBasicMaterial({ color: 0x405160, toneMapped: false }),
    )
    light.position.set(-0.103, 0.446, i * 0.027)
    body.add(light)
    leds.push(light)
  }
  for (let s of [-1, 1]) {
    const arrow = new T.Shape()
    arrow.moveTo(-0.031, -0.008)
    arrow.lineTo(0.003, -0.008)
    arrow.lineTo(0.003, -0.021)
    arrow.lineTo(0.034, 0)
    arrow.lineTo(0.003, 0.021)
    arrow.lineTo(0.003, 0.008)
    arrow.lineTo(-0.031, 0.008)
    const arrowObj = new T.Mesh(
      new T.ShapeGeometry(arrow),
      new T.MeshBasicMaterial({ color: 0x1a353c, side: T.DoubleSide, toneMapped: false }),
    )
    arrowObj.position.set(-0.105, 0.487, s * 0.085)
    arrowObj.rotation.y = -PI / 2
    if (s < 0) arrowObj.rotateZ(PI)
    body.add(arrowObj)
    direction.push(arrowObj)
  }
  show(false)
  let lastKey = '',
    lastFrame = -10,
    mirrorIndex = 0,
    lastMirrorPose = null,
    roll = 0,
    side = 0,
    raise = 0,
    dip = 0
  function show(flag) {
    root.visible = trim.visible = strip.visible = flag
    for (let o of [...leds, ...direction]) o.visible = flag
  }
  function paint(a, input, lights, beacon, rev) {
    const speed = (abs(a.speed) * 3.6).toFixed(1)
    const gear =
      abs(a.speed) < 0.025 && !input.gas
        ? 'N'
        : (abs(a.speed) > 0.025 ? a.speed : input.gas) < 0
          ? 'R'
          : 'F'
    let height = a.height.toFixed(2),
      tilt = a.tilt.toFixed(1).replace('-0.0', '0.0'),
      steer = Math.round(a.steer)
    for (let [i, o] of direction.entries())
      o.material.color.setHex((i ? steer > 3 : steer < -3) ? 0x59ffad : 0x23404c)
    for (let i = 0; i < 9; i++)
      leds[i].material.color.setHex(
        a.contact
          ? 0xff3b14
          : abs(i - 4) === abs(Math.round(steer / 12)) && (i - 4) * steer >= 0
            ? 0xffcb48
            : 0x233238,
      )
    const key = [
      speed,
      gear,
      height,
      tilt,
      steer,
      lights,
      beacon,
      input.brake,
      input.creep,
      a.load,
      a.contact,
      rev,
    ].join('/')
    if (key === lastKey) return
    lastKey = key
    {
      let { begin, rect, text, ctx } = left
      begin()
      text('TITAN', 23, 63, 54, amber)
      text('T30', 690, 62, 46, gray, 'right')
      rect(21, 107, 159, 151, gear === 'R' ? amber : gear === 'F' ? green : ice)
      text(gear, 100, 236, 149, '#0a1821', 'center')
      text(speed, 552, 239, 174, ice, 'right')
      text('km/h', 689, 230, 52, gray, 'right')
      rect(19, 278, 679, 7, '#3a4d5b')
      const flag = (x, w, txt, on, c) => {
        rect(x, 302, w, 101, on ? c : '#192a34')
        text(txt, x + w / 2, 370, 46, on ? '#101c23' : '#6d8592', 'center')
      }
      flag(20, 186, 'BRAKE', input.brake, red)
      flag(215, 146, 'LOW', input.creep, amber)
      function indicator(cx, on, beacon) {
        ctx.save()
        ctx.translate(cx, 351)
        ctx.strokeStyle = on ? (beacon ? amber : green) : '#576f7e'
        ctx.lineWidth = 9
        ctx.lineCap = 'round'
        ctx.beginPath()
        if (beacon) {
          ctx.roundRect(-29, -19, 58, 46, 13)
          ctx.moveTo(-41, 30)
          ctx.lineTo(41, 30)
          for (let i = -2; i <= 2; i++) {
            let t = i * 0.7
            ctx.moveTo(45 * sin(t), 8 - 45 * cos(t))
            ctx.lineTo(60 * sin(t), 8 - 60 * cos(t))
          }
        } else {
          ctx.moveTo(-2, -33)
          ctx.bezierCurveTo(66, -35, 66, 34, -2, 33)
          ctx.closePath()
          for (let i = -1; i <= 1; i++) {
            ctx.moveTo(-52, i * 20 + 10)
            ctx.lineTo(-17, i * 20)
          }
        }
        ctx.stroke()
        ctx.restore()
      }
      indicator(450, lights, false)
      indicator(612, beacon, true)
    }
    {
      let { begin, rect, text } = right
      begin()
      text('LIFT', 26, 62, 50, amber)
      text('TILT', 692, 62, 50, amber, 'right')
      text(height, 23, 199, 115)
      text('m', 290, 198, 62, gray)
      text((Number(tilt) > 0 ? '+' : '') + tilt + '°', 700, 199, 96, ice, 'right')
      for (let i = 0; i < 14; i++)
        rect(26 + i * 22, 226, 17, 21, i < Math.round(a.height * 5) ? amber : '#46606c')
      rect(398, 234, 292, 7, '#6b8490')
      rect(539, 218, 8, 37, ice)
      rect(532 + Number(tilt) * 15, 218, 23, 38, green)
      text('LOAD', 26, 318, 44, gray)
      text('STEER', 693, 318, 44, gray, 'right')
      text((a.load || 0) + ' kg', 23, 405, 78, a.load ? green : ice)
      text((steer < 0 ? 'L  ' : steer > 0 ? 'R  ' : '') + abs(steer) + '°', 690, 405, 77, ice, 'right')
    }
  }
  function position(cam, a, dt, held, lookAz, lookPitch) {
    const f = 1 - Math.exp(-dt * 8),
      goBack = held('KeyV'),
      lean = held('ArrowRight') - held('ArrowLeft')
    const yaw = a.yaw
    side +=
      ((goBack ? 0.35 : lean * 0.256) -
        bound(a.speed * a.speed * Math.tan((a.steer * PI) / 180) * 0.005, -0.018, 0.018) -
        side) *
      f
    raise = bound(raise + dt * 0.134 * (held('ArrowUp') - held('ArrowDown')), -0.085, 0.092)
    dip += (-a.acc * 0.006 - dip) * f
    roll += (-0.035 * lean - roll) * f
    const az = yaw + lookAz + goBack * PI,
      el = lookPitch - dip * 0.53
    cam.position.copy(
      truck.localToWorld(V(-0.239 + abs(side) * 0.21 + dip, 1.794 + raise - 0.022 * abs(lean), side)),
    )
    cam.lookAt(cam.position.clone().add(V(cos(az) * cos(el), sin(el), -sin(az) * cos(el))))
    cam.rotateZ(roll)
  }
  function updateMirrors(cam, time) {
    truck.updateMatrixWorld(true)
    cam.updateMatrixWorld()
    const pose = truck.worldToLocal(cam.position.clone())
    const full = time < lastFrame || !lastMirrorPose || lastFrame < 0
    if (
      !full &&
      lastMirrorPose.eye.distanceToSquared(pose) < 0.00001 &&
      truck.position.distanceToSquared(lastMirrorPose.pos) < 0.00004 &&
      abs(truck.rotation.y - lastMirrorPose.yaw) < 0.0015 &&
      time - lastFrame < 0.28
    )
      return
    if (!full && time - lastFrame < 0.047) return
    const prev = renderer.getRenderTarget(),
      auto = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    for (let m of mirrors) m.screen.visible = false
    const selected = mirrorIndex++ % 2
    for (let i = 0; i < mirrors.length; i++) {
      if (!full && i !== selected) continue
      const { camera, target, p, s } = mirrors[i]
      const pos = truck.localToWorld(p.clone().add(V(-0.035, 0, 0)))
      const dir = V(-1, -0.295 - (pose.y - 1.794) * 0.6, 0.116 * s - pose.z * 0.43)
      camera.position.copy(pos)
      camera.lookAt(pos.clone().add(dir.applyQuaternion(truck.quaternion)))
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    }
    renderer.setRenderTarget(prev)
    renderer.shadowMap.autoUpdate = auto
    for (let m of mirrors) m.screen.visible = true
    lastFrame = time
    lastMirrorPose = { eye: pose, pos: truck.position.clone(), yaw: truck.rotation.y }
  }
  return {
    dispose() {
      for (const m of mirrors) m.target.dispose()
    },
    paint,
    show,
    position,
    updateMirrors,
    reset() {
      raise = side = roll = dip = 0
      lastFrame = -10
    },
    centre() {
      raise = 0
    },
  }
}
