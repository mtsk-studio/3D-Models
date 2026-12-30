import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { surface, canvas, seed } from './finish.js'
import { layout, pitch, radius } from './controller.mjs'
const { PI, sin, cos } = Math,
  tau = PI * 2,
  V = (...p) => new T.Vector3(...p)
export function build(n, style, ground = 1, part = 'full') {
  const { levels, places, upper } = layout(n - ground - 1, ground)
  const dense = n > 8
  const { m, type, ink, mat } = surface(style),
    rnd = seed(100),
    top = (n - 1) * pitch,
    hy = top + 4.95
  const cache = new Map(),
    reuse = (key, fn) => {
      if (!cache.has(key)) cache.set(key, fn())
      return cache.get(key)
    }
  const buttons = [],
    leds = [],
    panels = [],
    landings = [],
    lobbies = [],
    extras = []
  function group(p, name, x = 0, y = 0, z = 0, rot = 0) {
    const o = new T.Group()
    o.name = name
    o.position.set(x, y, z)
    o.rotation.y = rot
    p?.add(o)
    return o
  }
  function mesh(p, a, geo, x = 0, y = 0, z = 0) {
    let q = new T.Mesh(geo, typeof a === 'string' ? m[a] : a)
    q.position.set(x, y, z)
    p.add(q)
    return q
  }
  const box = (p, a, x, y, z, w, h, d, b = 0) =>
    mesh(
      p,
      a,
      reuse(['b', w, h, d, b].join(), () =>
        b ? mergeVertices(new RoundedBoxGeometry(w, h, d, 1, b), 1e-5) : new T.BoxGeometry(w, h, d),
      ),
      x,
      y,
      z,
    )
  function cy(p, a, x, y, z, r, h, axis = 'y', segments = 24, r2 = r) {
    let q = mesh(
      p,
      a,
      reuse(['c', r, h, segments, r2].join(), () => new T.CylinderGeometry(r, r2, h, segments)),
      x,
      y,
      z,
    )
    if (axis === 'x') q.rotation.z = -PI / 2
    if (axis === 'z') q.rotation.x = PI / 2
    return q
  }
  function tor(p, a, x, y, z, r, t, segments = 48, axis = 'z') {
    const o = mesh(
      p,
      a,
      reuse(['t', r, t, segments].join(), () => new T.TorusGeometry(r, t, 8, segments)),
      x,
      y,
      z,
    )
    if (axis === 'y') o.rotation.x = PI / 2
    if (axis === 'x') o.rotation.y = PI / 2
    return o
  }
  function bar(p, a, start, end, r, s = 10) {
    const v = V(...start),
      w = V(...end),
      mid = v.clone().lerp(w, 0.5)
    const o = cy(p, a, ...mid.toArray(), r, w.distanceTo(v), 'y', s)
    o.quaternion.setFromUnitVectors(V(0, 1, 0), w.sub(v).normalize())
    return o
  }
  function path(p, a, pts, r, seg = 32) {
    const curve = new T.CatmullRomCurve3(pts.map((q) => V(...q)))
    return mesh(p, a, new T.TubeGeometry(curve, seg, r, 8, false))
  }
  function label(p, text, x, y, z, h, color = '#ffefd7', size = 48, max = 99, weight = 600) {
    const [a, b, c, d, ratio] = type(text, color, size, 'Arial', weight),
      g = new T.PlaneGeometry(Math.min(h * ratio, max), h)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, a + uv.getX(i) * c, b + uv.getY(i) * d)
    return mesh(p, ink, g, x, y, z)
  }
  function screen(p, id, x, y, z, w, h, small = false) {
    if (small && panels[0]) {
      const q = mesh(
        p,
        panels[0].q.material,
        reuse('hallDisplay', () => new T.PlaneGeometry(w, h)),
        x,
        y,
        z,
      )
      q.name = id
      q.userData.live = true
      return
    }
    let { g, t, c } = canvas(small ? 512 : 768, small ? 128 : 384)
    const mat = new T.MeshStandardMaterial({
      color: 0x090c0f,
      emissive: 0xffffff,
      emissiveMap: t,
      emissiveIntensity: 1.27,
      roughness: 0.35,
      metalness: 0.22,
    })
    mat.name = id + '_LED'
    const q = mesh(p, mat, new T.PlaneGeometry(w, h), x, y, z)
    q.name = id
    q.userData.live = true
    panels.push({ g, t, c, small, q })
  }
  // Reuse identical local geometry. Labels retain independent atlas coordinates.
  const shared = new Map()
  function batch(p) {
    const by = new Map()
    for (const obj of [...p.children]) {
      if (obj.isGroup) {
        if (!obj.userData.batched) batch(obj)
        continue
      }
      if (!obj.isMesh || obj.name || obj.userData.live) continue
      let mat = obj.material
      if (!by.has(mat)) by.set(mat, [])
      by.get(mat).push(obj)
    }
    for (const [mat, arr] of by) {
      const key =
        mat === ink || (!dense && p.name.startsWith('Select_'))
          ? null
          : p.name
              .replace(/^(Lobby|Portal|Landing|HallDoor|Call)_\d+/, '$1')
              .replace(/^Select_[BG0-9]+/, 'Key') +
            '|' +
            mat.name.replace(/.*_Light$/, 'Ring')
      if (key && shared.has(key)) {
        for (const obj of arr) p.remove(obj)
        mesh(p, mat, shared.get(key)).name = p.name + '_' + mat.name
        continue
      }
      const geos = arr.map((o) => {
        o.updateMatrix()
        const g = o.geometry.index ? o.geometry.clone() : mergeVertices(o.geometry, 1e-5)
        g.applyMatrix4(o.matrix)
        p.remove(o)
        return g
      })
      const g = geos.length === 1 ? geos[0] : mergeGeometries(geos)
      if (key) shared.set(key, g)
      g.computeBoundingSphere()
      mesh(p, mat, g).name = p.name + '_' + mat.name
    }
  }
  const root = group(null, 'ASCEND'),
    cab = group(root, 'Car'),
    shell = group(cab, 'Interior'),
    sling = group(cab, 'CarFrame'),
    tower = group(root, 'Hoistway'),
    motor = group(root, 'Machine'),
    counter = group(root, 'Counterweight'),
    cables = group(root, 'Suspension'),
    halls = group(root, 'Landings')
  root.userData = {
    storeys: n,
    upper,
    basements: ground,
    groundIndex: ground,
    levels,
    finish: ['Meridian', 'Industrial', 'Clinical', 'Weathered'][style],
    pitch,
    units: 'm',
    axis: 'Y up',
    capacityKg: 1000,
    roping: '1:1',
    sheaveRadius: radius,
    controller: 'controller.mjs',
  }
  function button(p, id, x, y, z, action, text, title = '', hall = -1, scale = 1) {
    const base = group(p, id, x, y, z),
      ring = m.Zinc.clone()
    ring.name = id + '_Light'
    if (scale !== 1) base.scale.set(scale, scale, 1)
    const compact = dense && hall < 0 && typeof action === 'number'
    const r = hall < 0 ? 0.043 : 0.042
    if (!compact) cy(base, 'Black', 0, 0, 0.003, r + 0.009, 0.012, 'z', 32)
    cy(base, 'Bright', 0, 0, 0.01, r + 0.006, 0.009, 'z', 32)
    if (!compact) cy(base, 'Black', 0, 0, 0.015, r + 0.003, 0.007, 'z', 32)
    tor(base, ring, 0, 0, 0.019, r - 0.001, compact ? 0.005 : 0.0036, compact ? 24 : 40)
    const key = group(base, id + '_Press', 0, 0, 0.018)
    if (!compact) cy(key, 'Bright', 0, 0, 0.001, r - 0.005, 0.009, 'z', 36)
    cy(
      key,
      action === 'alarm' ? 'Yellow' : action === 'open' ? 'Blue' : 'Face',
      0,
      0,
      0.005,
      r - 0.007,
      0.005,
      'z',
      36,
    )
    if (action === 'open' || action === 'close') {
      for (let s of [-1, 1]) {
        const v = (action === 'open' ? 1 : -1) * s
        for (let j of [-1, 1])
          bar(
            key,
            'White',
            [s * 0.012 + v * 0.006, 0, 0.009],
            [s * 0.012 - v * 0.006, j * 0.012, 0.009],
            0.0017,
            6,
          )
      }
      box(key, 'White', 0, 0, 0.009, 0.002, 0.032, 0.002)
    } else if (hall >= 0) {
      for (let s of [-1, 1])
        bar(key, 'White', [0, 0.011 * action, 0.009], [s * 0.017, -0.008 * action, 0.009], 0.003, 8)
    } else if (action === 'alarm') {
      cy(key, 'Black', 0, 0.001, 0.01, 0.009, 0.025, 'y', 12, 0.016)
      cy(key, 'Black', 0, -0.013, 0.01, 0.019, 0.004)
      cy(key, 'Black', 0, -0.018, 0.01, 0.004, 0.005, 'z')
    } else if (action === 'fan') {
      for (let i = 0; i < 4; i++) {
        let a = (i * PI) / 2
        let w = cy(key, 'White', cos(a) * 0.013, sin(a) * 0.013, 0.01, 0.008, 0.003, 'z', 12)
        w.scale.x = 1.4
        w.rotation.order = 'ZXY'
        w.rotation.z = a + 0.6
      }
      cy(key, 'White', 0, 0, 0.01, 0.004, 0.003, 'z')
    } else
      label(
        key,
        text,
        0,
        0,
        0.008,
        compact ? 0.062 : 0.057,
        action === ground ? '#ffd791' : '#ffffff',
        dense ? 51 : 68,
        0.063,
      )
    if (title) {
      label(base, title.toUpperCase(), 0.112, 0.011, 0.003, 0.023, '#f5e8d2', 36, 0.103, 600)
      if (typeof action === 'number') {
        const pattern =
          [1, 3, 9, 25, 17, 11, 27, 19, 10, 26][Number(text.slice(-1)) - 1] ?? (text === 'G' ? 27 : 3)
        for (let i = 0; i < 6; i++)
          if (pattern & (1 << i))
            cy(
              base,
              'Bright',
              0.072 + (i > 2 ? 0.011 : 0),
              -0.01 - (i % 3) * 0.008,
              0.002,
              0.0028,
              0.004,
              'z',
              8,
            )
        if (action === ground) label(base, '★', 0.136, -0.014, 0.003, 0.024, '#ffd48b', 42)
      }
    }
    let width = compact ? 0.111 : title ? 0.211 : 0.14
    base.userData = {
      kind: hall < 0 ? 'car' : 'landing',
      action,
      landing: hall,
      pressAxis: '-Z',
      stroke: 0.005,
    }
    buttons.push({ base, key, ring, action, hall, width, height: compact ? 0.111 : 0.133, until: 0 })
  }
  // Central opening. The two sills leave a small running clearance.
  for (let s of [-1, 1]) {
    box(shell, 'Inlay', s * 0.925, 1.27, -1.098, 0.638, 2.54, 0.068)
    box(shell, 'Bronze', s * 0.927, 1.27, -1.06, 0.622, 2.5, 0.014)
    for (let x of [0.625, 1.211]) box(shell, 'Trim', s * x, 1.265, -1.04, 0.02, 2.52, 0.034, 0.003)
    box(shell, 'Bright', s * 0.608, 1.138, -1.08, 0.018, 2.276, 0.084)
  }
  box(shell, 'Coal', 0, 2.41, -1.087, 1.224, 0.288, 0.09)
  box(shell, 'Bronze', 0, 2.41, -1.032, 1.22, 0.274, 0.024)
  box(shell, 'Lamp', 0, 2.28, -1.022, 1.2, 0.013, 0.016)
  box(shell, 'Black', 0, 2.401, -1.013, 0.426, 0.112, 0.019, 0.009)
  screen(shell, 'CarHeader', 0, 2.401, -1.001, 0.404, 0.101, true)
  // Main control station.
  const op = group(cab, 'OperatingPanel', 0.918, 0, -1.03)
  box(op, 'Black', 0, 1.318, 0, 0.502, 1.7, 0.065, 0.018)
  box(op, 'Trim', 0, 1.318, 0.034, 0.49, 1.69, 0.017, 0.008)
  box(op, 'Face', 0, 1.318, 0.044, 0.469, 1.672, 0.012, 0.005)
  box(op, 'Black', 0, 1.905, 0.052, 0.429, 0.255, 0.015, 0.007)
  screen(op, 'CabinDisplay', 0, 1.905, 0.061, 0.411, 0.216)
  for (let side of [-1, 1])
    for (let y of [0.518, 2.119]) cy(op, 'Bright', side * 0.197, y, 0.054, 0.005, 0.005, 'z', 8)
  label(op, 'A S C E N D', 0, 2.105, 0.051, 0.032, '#ffe5b3', 46)
  label(op, '1000 kg   /   13 PERSONS', 0, 1.73, 0.051, 0.028, '#f2eadf', 42)
  for (let i = -6; i < 7; i++)
    for (let j = 0; j < 3; j++) cy(op, 'Black', i * 0.015, 1.68 - j * 0.012, 0.052, 0.003, 0.002, 'z', 7)

  const cols = dense ? Math.max(3, Math.ceil(Math.sqrt(n * 0.79))) : 2
  const rows = Math.ceil(n / cols)
  const dx = 0.422 / cols,
    dy = Math.min(0.139, 0.601 / rows),
    scale = Math.min(1, Math.min(dx, dy) / 0.115)
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols),
      col = i % cols
    const y = dense ? 1.283 + (row - (rows - 1) / 2) * dy : 1.063 + row * (rows > 3 ? 0.158 : 0.222)
    const x = dense ? (col - (cols - 1) / 2) * dx : col ? 0.056 : -0.163
    button(
      op,
      'Select_' + levels[i],
      x,
      y,
      0.052,
      i,
      levels[i],
      dense ? '' : places[i],
      -1,
      dense ? scale : 1,
    )
  }
  for (let x of [-0.163, 0.056]) {
    button(
      op,
      x < 0 ? 'Reopen' : 'Close',
      x,
      0.853,
      0.052,
      x < 0 ? 'open' : 'close',
      '',
      x < 0 ? 'Open' : 'Close',
    )
    button(
      op,
      x < 0 ? 'Bell' : 'Fan',
      x,
      0.696,
      0.052,
      x < 0 ? 'alarm' : 'fan',
      '',
      x < 0 ? 'Alarm' : 'Fan',
    )
  }
  for (let y of [0.58, 0.957, 1.606]) box(op, 'Zinc', 0, y, 0.051, 0.388, 0.002, 0.002)
  label(op, 'CAR  01     /     A' + n, 0, 0.531, 0.052, 0.021, '#d7cbb7', 38)
  const plaque = group(shell, 'CarDirectory', -0.918, 0, -1.032)
  box(plaque, 'Trim', 0, 1.535, 0, 0.449, 0.86, 0.04, 0.009)
  box(plaque, 'Inlay', 0, 1.535, 0.022, 0.436, 0.844, 0.008)
  label(plaque, 'D I R E C T O R Y', 0, 1.883, 0.028, 0.031, '#f8d19a', 36)
  const directory = []
  if (n <= 8) {
    for (let i = 0; i < n; i++) directory.push([levels[i], places[i]])
  } else {
    if (ground) directory.push([ground === 1 ? 'B' : 'B1–B' + ground, 'Parking'])
    directory.push(['G', 'Main lobby'])
    for (let i = 1; i <= Math.min(4, upper); i++) directory.push([String(i), places[i + ground]])
    if (upper > 5) directory.push([upper === 6 ? '5' : '5–' + (upper - 1), 'Upper levels'])
    if (upper > 4) directory.push([String(upper), places[n - 1]])
  }
  for (let i = 0; i < directory.length; i++) {
    const y = 1.179 + (i * 0.603) / (directory.length - 1)
    const [tag, caption] = directory[i]
    label(plaque, tag, -0.124, y, 0.028, tag.length > 2 ? 0.034 : 0.055, '#ffdb9e', 44, 0.157)
    label(plaque, caption.toUpperCase(), 0.066, y, 0.028, 0.031, '#fff9eb', 36, 0.239)
    box(plaque, 'Trim', 0, y + 0.043, 0.027, 0.361, 0.001, 0.001)
  }
  // Cabin envelope and floating ceiling
  box(shell, 'Inlay', 0, -0.078, 0, 2.57, 0.128, 2.39)
  box(shell, 'Floor', 0, -0.009, 0, 2.45, 0.018, 2.196)
  for (let s of [-1, 1]) {
    for (let j of [0, 0.039]) {
      box(shell, j ? 'Trim' : 'Inlay', s * (1.131 - j), 0.001, 0, 0.019 - j * 0.37, 0.002, 1.987 - 2 * j)
      box(shell, j ? 'Trim' : 'Inlay', 0, 0.001, s * (0.987 - j), 2.253 - 2 * j, 0.002, 0.019 - j * 0.37)
    }
    box(shell, 'Coal', s * 1.265, 1.275, 0, 0.08, 2.55, 2.256)
    for (let i = 0; i < 4; i++) {
      const z = -0.784 + i * 0.531
      box(shell, 'Panels', s * 1.213, 1.292, z, 0.035, 2.33, 0.52, 0.004)
      for (let y of [0.117, 2.465]) box(shell, 'Trim', s * 1.2, y, z, 0.023, 0.016, 0.527)
      if (i < 3) box(shell, 'Trim', s * 1.2, 1.284, z + 0.266, 0.014, 2.4, 0.004)
    }
    for (let z of [-0.985, 0.994]) {
      box(shell, 'Trim', s * 1.19, 1.299, z, 0.028, 2.388, 0.087, 0.005)
      box(shell, 'Lamp', s * 1.174, 1.299, z, 0.009, 2.363, 0.03, 0.004)
    }
    box(shell, 'Bronze', s * 1.2, 0.052, 0, 0.041, 0.104, 2.215)
    cy(shell, 'Bright', s * 1.109, 0.91, 0.159, 0.034, 1.622, 'z', 24)
    for (let z of [-0.57, 0.15, 0.87]) {
      cy(shell, 'Trim', s * 1.155, 0.883, z, 0.02, 0.1, 'x')
      cy(shell, 'Bright', s * 1.19, 0.883, z, 0.046, 0.022, 'x')
    }
    for (let z of [-0.65, 0.969]) cy(shell, 'Trim', s * 1.109, 0.91, z, 0.035, 0.018, 'z')
    box(shell, 'Inlay', s * 1.149, 1.246, 1.093, 0.15, 2.5, 0.11)
    box(shell, 'Trim', s * 1.069, 1.24, 1.093, 0.014, 2.475, 0.132)
    box(shell, 'Inlay', 0, s > 0 ? 2.375 : 0.13, 1.087, 2.23, 0.264, 0.102)
    box(shell, 'Trim', 0, s > 0 ? 2.247 : 0.257, 1.053, 2.135, 0.018, 0.05)
  }
  box(shell, 'Glass', 0, 1.251, 1.091, 2.13, 1.98, 0.02)
  for (let j of [-1, 1]) {
    for (let y of [0.307, 2.2]) cy(shell, 'Bright', j * 1.014, y, 1.073, 0.017, 0.022, 'z', 12)
    box(shell, 'Trim', j * 1.021, 1.256, 1.067, 0.009, 1.89, 0.01)
  }
  label(shell, 'A S C E N D', 0, 2.36, 1.033, 0.065, '#ffe5b3', 46).rotation.y = PI
  cy(shell, 'Bright', 0, 0.91, 0.993, 0.032, 2.27, 'x')
  cy(shell, 'Trim', 0, 0.383, 1.013, 0.012, 2.26, 'x')
  box(shell, 'Coal', 0, 2.579, 0, 2.59, 0.128, 2.35)
  box(shell, 'Lamp', 0, 2.508, 0, 2.364, 0.029, 2.095)
  box(shell, 'Inlay', 0, 2.468, 0, 2.258, 0.069, 1.986, 0.013)
  for (let i = -1; i <= 1; i++) {
    box(shell, 'Bronze', 0, 2.43, i * 0.643, 2.228, 0.02, 0.626)
    box(shell, 'Lamp', 0, 2.417, i * 0.643, 1.907, 0.013, 0.442, 0.006)
    for (let s of [-1, 1])
      for (let j = -5; j <= 5; j++)
        box(shell, 'Black', s * 1.04, 2.418, i * 0.643 + j * 0.041, 0.081, 0.008, 0.012)
  }
  function doors(p, prefix, z) {
    for (let side of [-1, 1]) {
      const name = prefix + (side < 0 ? '_Left' : '_Right'),
        o = group(p, name, side * 0.3, 0, z)
      box(o, 'Door', 0, 1.133, 0, 0.597, 2.251, 0.047, 0.004)
      // Recessed sill protection and full-height return strips.
      box(o, 'Steel', 0, 0.063, 0, 0.575, 0.104, 0.049, 0.002)
      for (let k of [-1, 1]) box(o, 'Trim', side * 0.24, 1.17, k * 0.024, 0.005, 2.08, 0.001)
      for (let k of [-1, 1])
        box(o, k === side ? 'Trim' : 'Bright', k * 0.294, 1.132, 0, 0.008, 2.25, 0.05)
      box(o, 'Rubber', -side * 0.298, 1.134, 0, 0.003, 2.249, 0.047)
      box(o, 'Zinc', 0, 2.298, 0, 0.51, 0.096, 0.027)
      for (let x of [-0.211, 0.211]) {
        cy(o, 'Rubber', x, 2.353, 0, 0.041, 0.03, 'z')
        cy(o, 'Zinc', x, 2.353, 0, 0.03, 0.042, 'z')
        cy(o, 'Coal', x, 2.353, 0, 0.012, 0.05, 'z', 6)
      }
      if (prefix !== 'CarDoor') {
        for (let dx of [-0.037, 0.037])
          box(o, 'Zinc', side * 0.103 + dx, 2.125, 0.04, 0.011, 0.194, 0.035)
      }
      if (prefix === 'CarDoor') {
        for (let j = 0; j < 10; j++)
          box(o, 'Black', -side * 0.3, 0.118 + j * 0.207, 0, 0.003, 0.012, 0.015)
        box(
          o,
          'Frame',
          side * 0.139,
          side < 0 ? 2.493 : 2.41,
          -0.004,
          0.043,
          side < 0 ? 0.319 : 0.172,
          0.013,
        )
        box(o, 'Yellow', side * 0.139, side < 0 ? 2.65 : 2.496, -0.015, 0.081, 0.027, 0.039)
        // Pick-up shoe engages the corresponding landing door vane at the sill
        box(o, 'Yellow', side * 0.103, 2.125, -0.038, 0.052, 0.196, 0.028)
      }
    }
    // Roller latch on the trailing leaf hooks over the fixed keeper.
    const left = p.getObjectByName(prefix + '_Left')
    const latch = group(left, prefix + '_Latch', 0.222, 2.394, -0.017)
    box(latch, 'Yellow', 0.052, 0, 0, 0.139, 0.019, 0.016)
    box(latch, 'Yellow', 0.114, -0.012, 0, 0.014, 0.033, 0.016)
    cy(latch, 'Coal', 0, 0, 0, 0.009, 0.024, 'z', 8)
    box(left, 'Zinc', 0.222, 2.367, 0, 0.027, 0.069, 0.021)
    box(p, 'Frame', 0.022, 2.374, z - 0.013, 0.011, 0.017, 0.027)
    box(p, 'Frame', 0.022, 2.343, z, 0.041, 0.069, 0.012)
    box(p, 'Frame', 0, 2.306, z, 2.53, 0.017, 0.051)
    box(p, 'Zinc', 0, -0.044, z, 2.526, 0.088, 0.093)
    for (let i = -2; i <= 2; i++) box(p, 'Frame', 0, 0.0003, z + i * 0.016, 2.52, 0.001, 0.004)
  }
  doors(cab, 'CarDoor', -1.146)

  // Steel sling and door operator
  for (let s of [-1, 1]) {
    box(sling, 'Frame', s * 1.338, 1.386, 0, 0.07, 3.096, 0.197)
    for (let z of [-0.098, 0.098]) box(sling, 'Zinc', s * 1.34, 1.38, z, 0.081, 3.1, 0.018)
    for (let y of [-0.121, 2.849]) {
      box(sling, 'Blue', s * 1.392, y, 0, 0.118, 0.196, 0.222, 0.009)
      for (let z of [-0.08, 0.08]) cy(sling, 'Yellow', s * 1.42, y, z, 0.047, 0.04, 'z', 18)
    }
    box(sling, 'Frame', 0, s < 0 ? -0.218 : 2.809, 0, 2.76, 0.17, 0.27)
    for (let y of [-0.303, 2.724, 2.899]) box(sling, 'Zinc', 0, y, s * 0.135, 2.77, 0.021, 0.021)
    for (let y of [-0.241, 2.798])
      for (let x of [1.08, 1.2, 1.32]) cy(sling, 'Bright', x * s, y, 0.145, 0.024, 0.047, 'z', 6)
    for (let z of [-0.948, 0.948])
      bar(sling, 'Zinc', [s * 1.318, 1.072, 0], [s * 1.318, -0.17, z], 0.028)
    // guard rail
    cy(sling, 'Yellow', s * 1.167, 3.314, 0, 0.022, 1.86, 'z')
    for (let z of [-0.918, 0.918]) cy(sling, 'Yellow', s * 1.167, 2.972, z, 0.023, 0.699)
  }
  box(sling, 'Yellow', 0, 3.314, 0.929, 2.365, 0.046, 0.045)
  box(sling, 'Frame', 0, -0.389, -1.145, 1.34, 0.658, 0.023)
  box(sling, 'Yellow', 0, -0.697, -1.162, 1.318, 0.045, 0.012)
  for (let x = -0.58; x < 0.66; x += 0.123)
    box(sling, 'Coal', x, -0.697, -1.17, 0.044, 0.045, 0.005).rotation.z = -0.4
  const fan = group(sling, 'Ventilator', 0.736, 2.687, 0.553)
  cy(sling, 'Black', 0.736, 2.65, 0.553, 0.269, 0.054, 'y', 40)
  tor(sling, 'Zinc', 0.736, 2.693, 0.553, 0.261, 0.016, 40, 'y')
  for (let i = 0; i < 7; i++) {
    let a = (tau * i) / 7
    const q = box(fan, 'Cast', cos(a) * 0.141, 0, sin(a) * 0.141, 0.188, 0.013, 0.072, 0.005)
    q.rotation.y = -a
    q.rotation.x = 0.27
  }
  cy(fan, 'Blue', 0, 0, 0, 0.055, 0.053)
  for (let i = 1; i < 6; i++) tor(sling, 'Wire', 0.736, 2.725, 0.553, i * 0.046, 0.005, 32, 'y')
  box(sling, 'Yellow', -0.694, 2.764, 0.572, 0.572, 0.234, 0.321, 0.014)
  box(sling, 'Coal', -0.694, 2.883, 0.572, 0.536, 0.012, 0.277)
  for (let i = -1; i <= 1; i++)
    cy(
      sling,
      i === -1 ? 'Red' : i === 0 ? 'Green' : 'Zinc',
      -0.694 + i * 0.17,
      2.905,
      0.572,
      0.044,
      0.046,
    )
  path(
    sling,
    'Rubber',
    [
      [-0.7, 2.74, 0.74],
      [-0.85, 2.697, 0.845],
      [-1.085, 2.681, 0.725],
      [-1.04, 2.682, -0.703],
      [-0.826, 2.685, -0.93],
    ],
    0.02,
  )
  box(sling, 'Blue', 0, 2.569, -1.094, 2.515, 0.272, 0.094, 0.009)
  for (let s of [-1, 1]) {
    const roller = group(sling, 'DoorPulley_' + (s > 0 ? 'R' : 'L'), s * 1.095, 2.573, -1.161)
    cy(roller, 'Zinc', 0, 0, 0, 0.077, 0.035, 'z', 32)
    cy(roller, 'Yellow', 0, 0, -0.019, 0.059, 0.01, 'z', 32)
    cy(roller, 'Black', 0, 0, -0.025, 0.021, 0.012, 'z', 6)
    box(roller, 'Black', 0, 0.04, -0.027, 0.011, 0.025, 0.005)
    box(sling, 'Rubber', 0, 2.573 + s * 0.077, -1.161, 2.194, 0.012, 0.022)
  }
  cy(sling, 'Frame', 1.094, 2.589, -0.912, 0.105, 0.314, 'z')
  box(sling, 'Zinc', 0, 2.917, 0, 0.294, 0.051, 0.281)
  // CWT stack
  for (let side of [-1, 1]) {
    box(counter, 'Yellow', 1.7, 1.274, side * 0.52, 0.262, 2.573, 0.069)
    box(counter, 'Frame', 1.7, side < 0 ? 0.049 : 2.514, 0, 0.273, 0.126, 1.157)
    for (let y of [0.137, 2.42]) box(counter, 'Blue', 1.7, y, side * 0.6, 0.162, 0.218, 0.131)
    for (let i = 0; i < 5; i++)
      cy(counter, 'Bright', 1.7 + side * 0.138, 0.182 + i * 0.546, 0.52, 0.019, 0.017, 'x', 6)
  }
  for (let i = 0; i < 17; i++) {
    box(counter, 'Cast', 1.7, 0.175 + i * 0.135, 0, 0.222, 0.13, 0.98, 0.007)
    for (let z of [-0.355, 0.355]) box(counter, 'Frame', 1.7, 0.188 + i * 0.135, z, 0.224, 0.036, 0.085)
  }
  box(counter, 'Yellow', 1.7, 1.27, 0, 0.244, 0.169, 1.052)
  // Hoistway, rail brackets and pit buffers
  // Numbered access markers beside each rail. They remain legible in the follow camera.
  for (let i = 0; i < n; i++) {
    const y = i * pitch + 1.47
    box(tower, 'Blue', -1.778, y, -1.526, 0.302, 0.428, 0.046, 0.009)
    box(tower, 'Yellow', -1.778, y + 0.177, -1.556, 0.265, 0.035, 0.012)
    const tag = label(
      tower,
      levels[i],
      -1.778,
      y - 0.023,
      -1.554,
      0.202,
      '#fff0d6',
      dense ? 70 : 170,
      0.263,
      400,
    )
    tag.rotation.y = PI
  }
  const shaftH = hy + 1.05,
    centre = shaftH / 2 - 1.38
  for (let s of [-1, 1]) {
    for (let z of [-1.41, 1.337]) {
      let x = s < 0 ? -1.779 : 2.076
      box(tower, 'Frame', x, centre, z, 0.132, shaftH, 0.132)
      box(tower, 'Zinc', x + s * 0.05, centre, z, 0.054, shaftH, 0.153)
    }
    box(tower, 'Zinc', s * 1.479, centre, 0, 0.028, shaftH, 0.172)
    box(tower, 'Bright', s * 1.432, centre, 0, 0.085, shaftH, 0.022)
    box(tower, 'Zinc', 1.7, centre, s * 0.684, 0.165, shaftH, 0.029)
    box(tower, 'Bright', 1.7, centre, s * 0.635, 0.028, shaftH, 0.086)
    for (let i = 0; i <= n; i++) {
      let y = i * pitch - 0.352
      box(tower, 'Frame', 0.15, y, s * 1.4, 3.971, 0.177, 0.136)
      box(tower, 'Zinc', 0.15, y + 0.086, s * 1.4, 3.971, 0.015, 0.16)
      box(tower, 'Frame', s < 0 ? -1.779 : 2.076, y, 0, 0.103, 0.178, 2.837)
      if (s < 0) box(tower, 'Cast', -1.624, y, 0, 0.29, 0.092, 0.13)
      else {
        box(tower, 'Cast', 1.517, y, 0, 0.051, 0.108, 1.86)
        for (let z of [-0.913, 0.913]) box(tower, 'Cast', 1.802, y, z, 0.572, 0.106, 0.062)
      }
      box(tower, 'Cast', 1.896, y, s * 0.738, 0.36, 0.092, 0.093)
      for (let x of [-1.79, 2.085]) cy(tower, 'Bright', x, y, s * 1.474, 0.038, 0.029, 'z', 6)
    }
  }
  box(tower, 'Frame', 0.15, -1.441, 0, 4.09, 0.192, 3.14)
  box(tower, 'Cast', 0.15, -1.341, 0, 3.97, 0.022, 3.086)
  for (let x of [-0.913, 0.913, 1.7]) {
    let h = x === 1.7 ? 1.13 : 0.85
    box(tower, 'Coal', x, -1.298, 0, 0.359, 0.089, 0.391)
    cy(tower, 'Zinc', x, -1.259 + h / 2, 0, 0.063, h)
    cy(tower, 'Red', x, -1.259 + h, 0, 0.149, 0.072)
    cy(tower, 'Rubber', x, -1.213 + h, 0, 0.125, 0.045)
    path(
      tower,
      'Yellow',
      Array.from({ length: 201 }, (_, i) => [
        x + 0.113 * cos(0.298 * i),
        -1.258 + (i * (h - 0.04)) / 200,
        0.113 * sin(0.298 * i),
      ]),
      0.018,
      202,
    )
  }
  // Machine bed and traction drive. The sheave turns clockwise for upward car travel.
  for (let z of [-0.41, 0.41]) {
    box(motor, 'Frame', 0.15, hy - 0.595, z, 4, 0.224, 0.191)
    box(motor, 'Zinc', 0.15, hy - 0.475, z, 4, 0.024, 0.208)
    box(motor, 'Blue', 0.85, hy - 0.257, z, 0.549, 0.447, 0.161, 0.026)
    cy(motor, 'Zinc', 0.85, hy, z, 0.277, 0.201, 'z', 40)
    for (let i = 0; i < 8; i++)
      cy(
        motor,
        'Coal',
        0.85 + 0.211 * cos((i * PI) / 4),
        hy + 0.211 * sin((i * PI) / 4),
        z + Math.sign(z) * 0.106,
        0.02,
        0.029,
        'z',
        6,
      )
  }
  const wheel = group(motor, 'TractionSheave', radius, hy, 0)
  for (let i = 0; i < 10; i++) {
    let a = (i * tau) / 10
    const spoke = box(wheel, 'Yellow', cos(a) * 0.491, sin(a) * 0.491, 0, 0.581, 0.093, 0.231, 0.013)
    spoke.rotation.z = a
    for (let s of [-1, 1])
      cy(wheel, 'Frame', cos(a) * 0.194, sin(a) * 0.194, s * 0.175, 0.021, 0.038, 'z', 6)
  }
  cy(wheel, 'Yellow', 0, 0, 0, 0.246, 0.35, 'z', 48)
  cy(wheel, 'Frame', 0, 0, 0, 0.122, 1.249, 'z', 36)
  for (let j = 0; j < 7; j++) tor(wheel, 'Zinc', 0, 0, (j - 3) * 0.037, 0.836, 0.018, 96)
  for (let s of [-1, 1]) {
    tor(wheel, 'Yellow', 0, 0, s * 0.142, 0.796, 0.061, 80)
    tor(wheel, 'Frame', 0, 0, s * 0.187, 0.792, 0.019, 80)
    box(wheel, 'White', 0, 0.769, s * 0.202, 0.087, 0.118, 0.01)
  }
  for (let s of [-1, 1]) {
    const x = 0.85 + s * 0.766
    const pad = group(motor, s < 0 ? 'Brake_L' : 'Brake_R', x, hy + 0.109, -0.224)
    cy(pad, 'Rubber', 0, 0, 0, 0.069, 0.025, 'z')
    cy(pad, 'Bright', 0, 0, -0.024, 0.048, 0.044, 'z')
    cy(pad, 'Yellow', 0, 0, -0.099, 0.022, 0.082, 'z')
    box(motor, 'Red', x, hy + 0.109, -0.288, 0.179, 0.251, 0.076, 0.014)
    box(motor, 'Red', x + s * 0.121, hy + 0.109, 0, 0.054, 0.202, 0.621, 0.012)
    for (let dx of [-0.06, 0.06])
      for (let dy of [-0.09, 0.09])
        cy(motor, 'Bright', x + dx, hy + 0.109 + dy, -0.334, 0.011, 0.018, 'z', 6)
    box(motor, 'Red', 0.85 + s * 0.766, hy + 0.109, 0.263, 0.193, 0.302, 0.098, 0.023)
    box(motor, 'Coal', 0.85 + s * 0.766, hy - 0.161, 0.331, 0.117, 0.418, 0.061)
    cy(motor, 'Zinc', 0.85 + s * 0.766, hy + 0.108, 0.319, 0.067, 0.042, 'z')
  }
  cy(motor, 'Blue', 0.85, hy, 0.881, 0.452, 0.731, 'z', 48)
  for (let i = 0; i < 32; i++) {
    let a = (tau * i) / 32
    box(
      motor,
      'Blue',
      0.85 + 0.455 * cos(a),
      hy + 0.455 * sin(a),
      0.855,
      0.072,
      0.018,
      0.612,
    ).rotation.z = a
  }
  cy(motor, 'Frame', 0.85, hy, 1.247, 0.437, 0.064, 'z', 48)
  for (let i = 1; i < 8; i++) tor(motor, 'Coal', 0.85, hy, 1.285, 0.051 * i, 0.013)
  for (let side of [-1, 1]) {
    box(motor, 'Frame', 0.85 + side * 0.739, hy - 0.43, 0.371, 0.204, 0.108, 0.127)
    for (let j = 0; j < 4; j++)
      cy(
        motor,
        'Bright',
        0.85 + side * 0.766 + ((j % 2) - 0.5) * 0.12,
        hy + 0.109 + (Math.floor(j / 2) - 0.5) * 0.198,
        0.312,
        0.013,
        0.028,
        'z',
        6,
      )
  }
  box(motor, 'Blue', 0.85, hy + 0.483, 0.855, 0.365, 0.114, 0.315, 0.02)
  for (let x of [-1.78, 2.076]) {
    box(motor, 'Frame', x, hy - 0.792, 0, 0.184, 0.239, 2.856)
    box(motor, 'Zinc', x, hy - 0.679, 0, 0.212, 0.016, 2.842)
    for (let z of [-1.276, 1.276, -0.255, 0.255])
      cy(motor, 'Bright', x, hy - 0.654, z, 0.035, 0.045, 'y', 6)
  }
  // Extend the pedestal rails behind the motor and below its control cabinet.
  for (let x of [0.561, 1.14]) {
    box(motor, 'Frame', x, hy - 0.542, 0.817, 0.112, 0.167, 1.091)
    box(motor, 'Blue', x, hy - 0.399, 0.95, 0.14, 0.152, 0.527)
  }
  for (let x of [-0.629, -1.104]) box(motor, 'Zinc', x, hy - 0.484, 0.018, 0.107, 0.076, 1.071)
  for (let x of [-1.132, -0.611]) cy(motor, 'Black', x, hy + 0.158, -0.281, 0.021, 0.027, 'z', 8)
  box(motor, 'Frame', -0.87, hy + 0.038, -0.285, 0.429, 0.316, 0.022, 0.01)
  for (let j = 0; j < 3; j++)
    cy(motor, ['Green', 'Amber', 'Black'][j], -1.001 + j * 0.126, hy + 0.106, -0.308, 0.024, 0.027, 'z')
  for (let j = 0; j < 8; j++)
    box(motor, 'Coal', -0.87, hy - 0.171 - j * 0.026, -0.282, 0.382, 0.012, 0.029)
  const driveLabel = group(motor, 'DriveLabel', -0.87, hy, -0.304, PI)
  label(driveLabel, 'ASCEND', 0, -0.022, 0.001, 0.072, '#ffe6b3', 48)
  box(motor, 'Yellow', -0.87, hy - 0.019, 0.057, 0.694, 0.894, 0.665, 0.021)
  box(motor, 'Frame', -0.87, hy - 0.02, 0.396, 0.641, 0.83, 0.02)
  label(motor, 'ASCEND', -0.87, hy + 0.163, 0.412, 0.104, '#fff9e9', 48)
  for (let i = 0; i < 7; i++)
    box(motor, 'Black', -0.87, hy - 0.106 - i * 0.031, 0.412, 0.431, 0.013, 0.011)
  for (let i = -1; i <= 1; i++)
    path(
      motor,
      'Rubber',
      [
        [-0.845 + i * 0.065, hy + 0.38, 0.063],
        [-0.88 + i * 0.065, hy + 0.599, 0.285],
        [-0.74 + i * 0.08, hy + 0.617, 0.797],
        [0.39 + i * 0.04, hy + 0.525, 0.833],
        [0.85 + i * 0.056, hy + 0.53, 0.84],
      ],
      0.024,
    )
  // Six independent hitch rods, rope legs and constant-radius crowns
  const runA = group(cables, 'CarRopes'),
    runB = group(cables, 'WeightRopes')
  for (let j = 0; j < 6; j++) {
    const z = (j - 2.5) * 0.037
    cy(runA, 'Wire', 0, 0.5, z, 0.009, 1, 'y', 10)
    cy(runB, 'Wire', 1.7, 0.5, z, 0.009, 1, 'y', 10)
    mesh(cables, 'Wire', new T.TorusGeometry(radius, 0.009, 8, 72, PI), radius, hy, z)
    for (let [parent, x, y] of [
      [sling, 0, 2.935],
      [counter, 1.7, 2.576],
    ]) {
      cy(parent, 'Bright', x, y + 0.144, z, 0.009, 0.304)
      cy(parent, 'Frame', x, y + 0.059, z, 0.015, 0.124)
      cy(parent, 'Yellow', x, y + 0.134, z, 0.018, 0.03, 'y', 6)
      cy(parent, 'Zinc', x, y + 0.23, z, 0.016, 0.104, 'y', 12, 0.009)
    }
  }
  for (let x of [-1.74, 2.036]) {
    for (let i = 0; i < n; i++) {
      const a = i * pitch - 0.344
      bar(tower, 'Zinc', [x, a, -1.283], [x, a + pitch, 1.27], 0.028)
      bar(tower, 'Zinc', [x, a, 1.27], [x, a + pitch, -1.283], 0.028)
    }
  }
  const governor = group(root, 'Governor')
  for (let [name, y, r] of [
    ['GovernorDrive', hy - 0.368, 0.221],
    ['Tensioner', -0.876, 0.221],
  ]) {
    const pulley = group(governor, name, -1.617, y, -0.807)
    cy(pulley, 'Yellow', 0, 0, 0, r, 0.075, 'x', 32)
    tor(pulley, 'Wire', 0, 0, 0, r, 0.008, 48, 'x')
    for (let j = 0; j < 6; j++)
      cy(pulley, 'Coal', 0, 0.144 * cos((j * PI) / 3), 0.144 * sin((j * PI) / 3), 0.044, 0.079, 'x', 12)
    cy(governor, 'Zinc', -1.677, y, -0.807, 0.041, 0.281, 'x')
    box(governor, 'Frame', -1.769, y, -0.807, 0.071, 0.143, 1.415)
  }
  for (let z of [-1.028, -0.586]) cy(governor, 'Wire', -1.617, (hy - 1.244) / 2, z, 0.007, hy + 0.508)
  box(sling, 'Yellow', -1.475, 0.218, -0.586, 0.335, 0.17, 0.113)
  // travelling electrical umbilical, two straight runs and travelling U bend
  const loop = group(cables, 'FlexLoop')
  mesh(loop, 'Rubber', new T.TorusGeometry(0.152, 0.021, 8, 36, PI), -1.547, 0, 0.829).rotation.z = PI
  cy(group(cables, 'FlexFixed'), 'Rubber', -1.699, 0.5, 0.829, 0.021, 1)
  cy(group(cables, 'FlexCar'), 'Rubber', -1.395, 0.5, 0.829, 0.021, 1)
  box(sling, 'Coal', -1.354, 0.156, 0.829, 0.164, 0.178, 0.15)
  box(tower, 'Cast', -1.744, top * 0.5 + 0.156, 0.829, 0.148, 0.314, 0.159)

  // Landing equipment is separate from the removable lobby interiors.
  const palettes = [0x495465, 0x2e554f, 0x895042, 0x354760, 0x5d5648, 0x2e454a, 0x55434d, 0x58635d]
  function planter(scene, x, z, h) {
    cy(scene, 'Inlay', x, 0.287, z, 0.264, 0.574, 'y', 24, 0.2)
    cy(scene, 'Trim', x, 0.554, z, 0.266, 0.038)
    cy(scene, 'Black', x, 0.574, z, 0.24, 0.012)
    for (let j = 0; j < 22; j++) {
      let a = j * 2.4,
        w = 0.173 + rnd() * 0.35,
        d = 0.219 + h * rnd(),
        o = V(x, 0.58, z)
      const tip = V(x + w * cos(a), 0.58 + d, z + w * sin(a)),
        b = o.clone().lerp(tip, 0.41)
      bar(scene, 'Plant', o.toArray(), b.toArray(), 0.007, 5)
      const leaf = mesh(
        scene,
        j % 3 ? 'Plant' : 'Leaf',
        reuse('leaf', () => new T.SphereGeometry(1, 7, 6)),
        ...b.lerp(tip, 0.47).toArray(),
      )
      leaf.scale.set(0.073, d * 0.404, 0.03)
      leaf.quaternion.setFromUnitVectors(V(0, 1, 0), tip.sub(o).normalize())
    }
  }
  const accents = palettes.map((c, i) => mat('Storey_' + i, c, 0.16, 0.51))
  for (let i = 0; i < n && part !== 'cab'; i++) {
    const a = accents[(i - ground + 81) % palettes.length]
    let land = group(halls, 'Landing_' + i, 0, i * pitch, 0),
      front = group(land, 'Portal_' + i, 0, 0, -1.36, PI)
    landings.push(land)
    doors(land, 'HallDoor_' + i, -1.251)
    const lobby = group(halls, 'Lobby_' + i, 0, i * pitch, 0)
    lobbies.push(lobby)
    for (let s of [-1, 1]) {
      box(front, 'Tile', s * 0.996, 1.254, 0, 0.772, 2.508, 0.13)
      box(front, 'Inlay', s * 0.697, 1.19, 0.065, 0.179, 2.38, 0.098)
      box(front, 'Bronze', s * 0.684, 1.183, 0.129, 0.152, 2.366, 0.037, 0.008)
      box(front, 'Trim', s * 0.621, 1.158, 0.027, 0.036, 2.315, 0.216)
      box(front, 'Trim', s * 1.361, 1.23, 0.061, 0.023, 2.46, 0.025)
      box(front, 'Lamp', s * 0.799, 1.17, 0.07, 0.01, 2.34, 0.014)
    }
    box(front, 'Tile', 0, 2.426, 0, 1.27, 0.325, 0.13)
    box(front, 'Inlay', 0, 2.345, 0.054, 1.556, 0.165, 0.13)
    box(front, 'Bronze', 0, 2.337, 0.127, 1.517, 0.145, 0.041)
    box(front, 'Black', 0, 2.367, 0.153, 0.446, 0.111, 0.015)
    screen(front, 'Position_' + i, 0, 2.366, 0.162, 0.418, 0.104, true)
    box(front, 'Trim', 1.04, 1.331, 0.075, 0.212, 0.628, 0.029, 0.009)
    box(front, 'Face', 1.04, 1.331, 0.092, 0.198, 0.616, 0.013)
    label(front, levels[i], 1.04, 1.534, 0.102, 0.136, '#ffdea7', dense ? 44 : 64, 0.163)
    for (let s of [-1, 1])
      if (i + s >= 0 && i + s < n)
        button(
          front,
          'Call_' + i + (s > 0 ? '_Up' : '_Down'),
          1.04,
          1.231 + s * 0.079,
          0.102,
          s,
          '',
          '',
          i,
        )
    label(front, levels[i], -1.044, 1.565, 0.07, 0.439, '#312720', dense ? 51 : 92, 0.424, 500)
    label(front, places[i].toUpperCase(), -1.044, 1.318, 0.07, 0.059, '#312720', dense ? 29 : 36, 0.341)
    // Interior lobby. The back feature wall is visible through open car doors.
    for (let side of [-1, 1]) {
      box(front, 'Bronze', side * 0.601, 1.146, -0.024, 0.008, 2.288, 0.098)
      box(front, 'Coal', side * 0.591, 2.256, -0.034, 0.008, 0.026, 0.081)
    }
    if (part === 'shaft') continue
    const gold = '#ffdda2'
    label(lobby, levels[i], 0, 1.76, -5.425, 1.283, '#fff0d6', dense ? 70 : 170, 1.605, 400)
    label(lobby, places[i].toUpperCase(), 0, 0.92, -5.422, 0.207, gold, dense ? 33 : 64, 1.748)
    box(lobby, a, 0, 1.531, -5.504, 2.281, 3.061, 0.138)
    box(lobby, a, 2.38, 0.497, -4.051, 0.57, 0.128, 1.815, 0.043)
    if (i > 0) {
      const decor = lobbies[0].children.find((o) => o.name === 'Furnishing_0').clone()
      decor.name = 'Furnishing_' + i
      lobby.add(decor)
      continue
    }
    const fitting = group(lobby, 'Furnishing_0')
    furnish(fitting)
    batch(fitting)
    fitting.userData.batched = true
    function furnish(lobby) {
      box(lobby, 'Frame', 0, -0.156, -3.478, 5.97, 0.284, 4.37)
      for (let j = -2; j <= 2; j++)
        for (let k = 0; k < 4; k++)
          box(lobby, 'Tile', j * 1.185, -0.007, -1.87 - k * 1.08, 1.181, 0.014, 1.075)
      box(lobby, 'Cream', 0, 3.131, -3.51, 6, 0.114, 4.395)
      for (let s of [-1, 1]) {
        box(lobby, 'Tile', s * 2.17, 1.535, -1.367, 1.583, 3.07, 0.12)
        box(lobby, 'Bronze', s * 2.044, 1.486, -1.435, 0.036, 2.957, 0.024)
        box(lobby, 'Tile', s * 2.92, 1.52, -3.49, 0.12, 3.04, 4.14)
        box(lobby, 'Inlay', s * 2.837, 0.095, -3.49, 0.054, 0.19, 4.14)
        for (let z of [-2.54, -4.41]) {
          box(lobby, 'Inlay', s * 2.85, 1.681, z, 0.08, 1.29, 0.144)
          cy(lobby, 'Lamp', s * 2.766, 1.681, z, 0.049, 1.2)
          cy(lobby, 'Bright', s * 2.765, 1.681, z, 0.051, 0.121)
        }
        box(lobby, 'Lamp', s * 1.914, 3.064, -3.44, 0.094, 0.041, 3.772)
        box(lobby, 'Panels', s * 2.025, 1.53, -5.535, 1.792, 3.034, 0.115)
        for (let j = 0; j < 22; j++)
          box(lobby, 'Inlay', s * (1.182 + j * 0.078), 1.529, -5.451, 0.031, 3.038, 0.059)
        box(lobby, 'Lamp', s * 1.131, 1.531, -5.42, 0.023, 3.014, 0.029)
        box(lobby, 'Trim', s * 1.045, 1.528, -5.425, 0.011, 2.79, 0.028)
        box(lobby, 'Trim', s * 1.104, 0.001, -3.416, 0.017, 0.002, 4.146)
      }
      box(lobby, 'Tile', 0, 2.813, -1.371, 2.78, 0.534, 0.126)

      label(
        lobby,
        ['M E R I D I A N', 'W O R K S', 'M E D I C A L', 'A N N E X'][style],
        0,
        2.559,
        -5.428,
        0.099,
        gold,
        42,
      )

      box(lobby, 'Trim', 0, 1.173, -5.427, 0.69, 0.013, 0.018)

      planter(lobby, -1.803, -4.809, 1.77)
      planter(lobby, 2.292, -2.041, 1.244)
      box(lobby, 'Inlay', 2.38, 0.391, -4.051, 0.604, 0.128, 1.831, 0.044)
      for (let z of [-4.85, -3.25]) box(lobby, 'Trim', 2.38, 0.19, z, 0.51, 0.38, 0.046)
    }
  }
  // Front and rear connection points for game engines.
  group(cab, 'RiderSocket', 0, 0, 0.54)
  group(cab, 'EyeSocket', 0, 1.54, 0.793)
  group(cab, 'CurtainSensor', 0, 1.119, -1.19).userData = { halfExtents: [0.59, 1.12, 0.197] }
  batch(root)
  for (let q of cache.values()) q.dispose()
  return { root, cab, ground, buttons, leds, panels, landings, lobbies, extras, m, top, hy, n, style }
}
