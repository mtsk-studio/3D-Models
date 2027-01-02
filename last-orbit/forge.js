import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const tau = Math.PI * 2,
  { sin, cos, PI } = Math,
  V = T.Vector3
const mix = (a, b, f) => a + (b - a) * f
import { materialTile } from './surfaces.js'
export function forge() {
  const root = new T.Group()
  root.name = 'Last_Orbit'
  root.scale.setScalar(0.001)
  const damask = materialTile('steel'),
    cast = materialTile('brass'),
    skin = materialTile('leather')
  function metal(name, color, metalness, roughness, d = 0) {
    const maps = ['Black leather', 'Cord', 'Waxed linen'].includes(name)
      ? skin
      : ['Meteorite', 'Oxidized iron'].includes(name)
        ? damask
        : cast
    const m = new T.MeshStandardMaterial({
      name,
      color,
      metalness,
      roughness: d ? roughness * 1.29 : roughness,
      side: T.DoubleSide,
      ...(d ? { ...maps, normalScale: new T.Vector2(d, d) } : {}),
    })
    return m
  }
  const steel = metal('Meteorite', 0x53637a, 0.89, 0.315, 0.34),
    silver = metal('Honed edge', 0xf3f4ff, 0.94, 0.18, 0.13),
    bright = metal('Polished wire', 0xffd693, 0.87, 0.245, 0.18),
    gold = metal('Antique gold', 0xf4a74d, 0.86, 0.32, 0.53),
    line = metal('Orbital inlay', 0xffcf74, 0.77, 0.32, 0.32),
    rim = metal('Corona', 0xffcb72, 0.7, 0.24),
    patina = metal('Bronze recess', 0x673415, 0.81, 0.43, 0.52),
    dark = metal('Oxidized iron', 0x191a25, 0.62, 0.41, 0.42),
    hide = metal('Black leather', 0x4d3039, 0.02, 0.495, 0.92),
    piping = metal('Cord', 0x5d3525, 0.07, 0.42, 0.68),
    linen = metal('Waxed linen', 0xc68b54, 0.08, 0.49, 0.67),
    voidM = metal('Umbra', 0x020102, 0, 1)
  const rings = [],
    batch = new Map()
  function group(name, parent = root) {
    const g = new T.Group()
    g.name = name
    parent.add(g)
    return g
  }
  const blade = group('Blade')
  let part = blade
  // Both shoulders follow the guard's circumference. The end section is
  // buried in the annulus between its 100 mm bore and 119 mm outside radius.
  function fitShoulder(g) {
    const p = g.attributes.position
    let changed = false
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i)
      if (x >= 188) continue
      const t = T.MathUtils.clamp((188 - x) / 87, 0, 1)
      const w = t * t * (3 - 2 * t)
      const seat = Math.sqrt(109 * 109 - y * y)
      p.setX(i, x + (seat - 101) * w)
      p.setZ(i, p.getZ(i) * (1 + 0.43 * w))
      changed = true
    }
    if (changed) {
      const original = g.attributes.normal.clone()
      g.computeVertexNormals()
      // Sphere pole seam vertices are present in the UV chart but unindexed.
      const n = g.attributes.normal
      for (let i = 0; i < n.count; i++)
        if (n.getX(i) === 0 && n.getY(i) === 0 && n.getZ(i) === 0)
          n.setXYZ(i, original.getX(i), original.getY(i), original.getZ(i))
    }
  }
  function add(g, m, p = [0, 0, 0], rot = [0, 0, 0], planar = false) {
    g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rot)))
    g.translate(...p)
    if (planar) {
      const scale = m === steel || m === dark ? 264 : m === hide ? 70 : 116
      let a = g.attributes.position,
        uv = g.attributes.uv
      for (let i = 0; i < a.count; i++)
        uv.setXY(i, (a.getX(i) + a.getZ(i) * 0.23) / scale, (a.getY(i) + a.getZ(i) * 0.71) / scale)
    }
    if (part === blade) fitShoulder(g)
    let key = part.id + '-' + m.id
    if (!batch.has(key)) batch.set(key, { part, m, list: [] })
    batch.get(key).list.push(g)
  }
  function tube(points, r, m, steps = 32, sides = 8) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new V(...p)))
    add(new T.TubeGeometry(curve, steps, r, sides, false), m)
  }
  function hoop(r, w, m, x = 0, y = 0, z = 0, axis = false, n = 112) {
    add(new T.TorusGeometry(r, w, 10, n), m, [x, y, z], [0, axis ? PI / 2 : 0, 0])
  }
  function stud(x, y, z, r, h, m, n = 36) {
    add(new T.CylinderGeometry(r, r, h, n), m, [x, y, z], [PI / 2, 0, 0], true)
  }
  function turned(profile, m, axisX = false, offset = [0, 0, 0], n = 96) {
    const geom = new T.LatheGeometry(
      profile.map(([a, r]) => new T.Vector2(r, a)),
      n,
    )
    // Lathe end caps meet at the axis. Keep one triangle per fan segment.
    if (profile.some(([, r]) => r === 0)) {
      const indices = geom.index.array,
        valid = []
      for (let i = 0; i < indices.length; i += 3) {
        const tri = indices.slice(i, i + 3)
        if (tri.filter((j) => profile[j % profile.length][1] === 0).length < 2) valid.push(...tri)
      }
      geom.setIndex(valid)
    }
    add(geom, m, offset, axisX ? [0, 0, -PI / 2] : [PI / 2, 0, 0], true)
  }
  // Hard breaks between ground planes, continuous normals within each strip.
  function sheet(rows, materials, flip = false, wrapUV = false) {
    for (let j = 0; j < materials.length; j++) {
      let pos = [],
        idx = [],
        uv = []
      for (let i = 0; i < rows.length; i++) {
        pos.push(...rows[i][j], ...rows[i][j + 1])
        if (wrapUV) {
          const u = i / 18 // two texture repeats per revolution, continuous along the spiral
          uv.push(u, rows[i][j][0] / 70, u, rows[i][j + 1][0] / 70)
        } else uv.push(i / rows.length, 0, i / rows.length, 1)
        const k = 2 * i
        if (i) idx.push(k - 2, k, k - 1, k - 1, k, k + 1)
      }
      let g = new T.BufferGeometry()
      g.setIndex(flip ? idx.reverse() : idx)
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      g.computeVertexNormals()
      add(g, materials[j], [0, 0, 0], [0, 0, 0], !wrapUV)
    }
  }
  // Section measurements in millimetres, x along the blade. The open lancet closes at station 456.
  const beds = [
    [101, 86, -88, 7, -10],
    [110, 81, -84, 10, -14],
    [138, 72, -76, 19, -25],
    [170, 67, -72, 22, -27],
    [210, 64, -70, 22, -28],
    [255, 63, -71, 19, -28],
    [310, 63, -74, 13, -24],
    [360, 64, -77, 5, -19],
    [405, 65, -80, -2, -14],
    [456, 66, -81, -8, -8],
    [530, 65, -83, -9, -9],
    [620, 63, -81, -9, -9],
    [710, 58, -75, -8, -8],
    [790, 51, -65, -6, -6],
    [865, 43, -52, -4, -4],
    [940, 33, -37, -2, -2],
    [1010, 20, -21, -1, -1],
    [1060, 10, -10, 0, 0],
    [1105, 0.12, -0.12, 0, 0],
  ]
  function row(x) {
    let i = 1
    while (i < beds.length - 1 && beds[i][0] < x) i++
    const a = beds[i - 1],
      b = beds[i],
      t = (x - a[0]) / (b[0] - a[0])
    return a.map((v, j) => mix(v, b[j], t))
  }
  const sampled = []
  for (const [i, station] of beds.entries()) {
    if (i) {
      let x0 = beds[i - 1][0]
      let count = station[0] < 211 ? 8 : 1
      for (let k = 1; k < count; k++) sampled.push(row(mix(x0, station[0], k / count)))
    }
    sampled.push(station)
  }
  const depth = (x) => (x < 790 ? 12.5 - (x - 82) * 0.004 : (9.668 * (1106 - x)) / 316)
  const mid = (x) => (row(x)[3] + row(x)[4]) * 0.5
  for (const d of [1, -1]) {
    const outer = [],
      inside = [],
      web = []
    for (const [x, top, bot, hi, lo] of sampled) {
      const y = d > 0 ? top : bot,
        a = d > 0 ? hi : lo,
        h = depth(x),
        e = Math.min(10, Math.abs(y - a) * 0.24)
      const z = h * 0.77,
        b = y - d * e
      outer.push([
        [x, b, -z],
        [x, y, -0.038 * h],
        [x, y, 0.038 * h],
        [x, b, z],
      ])
      web.push([
        [x, a, -h],
        [x, b, -z],
      ])
      inside.push([
        [x, b, z],
        [x, a, h],
      ])
    }
    sheet(outer, [silver, silver, silver], d > 0)
    // Subdivide across the width so the entire shoulder, including its
    // raised wire detail, conforms to the round seat from either face.
    for (const path of [web, inside]) {
      const face = path.map(([a, b]) =>
        Array.from({ length: 9 }, (_, i) => a.map((v, k) => mix(v, b[k], i / 8))),
      )
      sheet(face, Array(8).fill(steel), d > 0)
    }
    const groove = []
    for (const [x, top, bot, hi, lo] of sampled.filter((p) => p[0] <= 456)) {
      const y = d > 0 ? hi : lo,
        h = depth(x),
        w = Math.min(8, (456 - x) * 0.07 + 1)
      groove.push([
        [x, y + d * w, -h - 0.15],
        [x, y + d * 1.2, -h - 1],
        [x, y, -h * 0.6],
        [x, y, h * 0.6],
        [x, y + d * 1.2, h + 1],
        [x, y + d * w, h + 0.15],
      ])
    }
    sheet(groove, [gold, bright, patina, bright, gold], d < 0)
    for (const f of [-1, 1]) {
      tube(
        sampled
          .slice(0, -1)
          .map(([x, t, b, u, l]) => [
            x,
            (d > 0 ? t : b) - d * Math.min(10, Math.abs(d > 0 ? t - u : b - l) * 0.24),
            f * depth(x) * 0.77,
          ]),
        0.46,
        bright,
        128,
      )
      tube(
        [
          [143, 36],
          [182, 40],
          [256, 41],
          [335, 33],
          [403, 21],
          [465, 10],
          [521, 2],
        ].map(([x, y]) => [x, mid(x) + d * y, f * (depth(x) - 0.62)]),
        0.64,
        gold,
        62,
      )
    }
  }
  for (const f of [1, -1]) {
    tube(
      beds.slice(9).map(([x]) => [x, mid(x), f * depth(x)]),
      0.89,
      line,
      152,
    )
    for (const [x, r] of [
      [552, 10.2],
      [650, 7.6],
      [750, 16.3],
      [838, 7],
      [911, 5.4],
      [967, 3.35],
      [1030, 2.35],
    ]) {
      const y = mid(x),
        z = f * depth(x)
      stud(x, y, z, r, 2.15, line, 52)
      hoop(r - 0.36, 0.69, bright, x, y, z + f * 0.92, false, 52)
      if (r > 6) {
        hoop(r * 0.74, 0.22, gold, x, y, z + f * 1.1, false, 44)
        add(
          new T.SphereGeometry(r * 0.72, 32, 12).scale(1, 1, 0.115),
          line,
          [x, y, z + f * 0.97],
          [0, 0, 0],
          true,
        )
      }
    }
  }

  // Pierced filigree, individually milled sunbursts and beaded bezels.
  for (const f of [-1, 1]) {
    for (const d of [-1, 1]) {
      for (let j = 0; j < 2; j++) {
        const path = [
          [116, 31],
          [138, 34],
          [177, 37],
          [235, 39],
          [289, 36],
          [330, 30],
          [382, 22],
          [425, 15],
          [468, 7],
        ]
        tube(
          path.map(([x, y]) => [x, mid(x) + d * (y + j * 2.35), f * (depth(x) - 0.72)]),
          j ? 0.24 : 0.43,
          j ? bright : patina,
          84,
          6,
        )
      }
      for (let i = 0; i < 4; i++) {
        const x = 127 + i * 7.2,
          y = mid(x) + d * (46 + 0.4 * i),
          z = f * (depth(x) - 1.48)
        add(new T.SphereGeometry(1.48 - i * 0.19, 12, 8), bright, [x, y, z])
      }
    }
    for (const [x, r] of [
      [552, 10.2],
      [650, 7.6],
      [750, 16.3],
      [838, 7],
      [911, 5.4],
    ]) {
      const y = mid(x),
        z = f * depth(x)
      const n = r > 12 ? 48 : 24
      for (let k = 0; k < n; k++) {
        const a = (k * tau) / n
        const at = (l, h) => [x + cos(a) * l, y + sin(a) * l, z + f * h]
        tube([at(r * 0.76, 1.13), at(r * 0.91, 1.15)], 0.17, k % 3 ? patina : bright, 1, 5)
        if (k % 3 === 0) add(new T.SphereGeometry(0.35, 8, 5), bright, at(r * 0.84, 1.35))
      }
      if (r > 7) {
        for (let k = 0; k < 8; k++) {
          const a = (k * PI) / 4 + 0.2,
            l = r * (k % 2 ? 0.32 : 0.57)
          tube(
            [
              [x + cos(a) * r * 0.118, y + sin(a) * r * 0.118, z + f * (0.99 + r * 0.082)],
              [
                x + cos(a) * l,
                y + sin(a) * l,
                z + f * (0.99 + 0.083 * r * Math.sqrt(1 - (l / (r * 0.72)) ** 2)),
              ],
            ],
            0.29,
            patina,
            3,
            5,
          )
        }
        stud(x, y, z + f * (1.1 + r * 0.083), r * 0.12, 0.46, bright, 20)
      }
    }
  }
  // Twin hairlines follow the edge grind. Draw the open elliptical
  // orbits at the same depth as the two cambered blade faces.
  for (const f of [-1, 1])
    for (const d of [-1, 1]) {
      function facePoint(x, t, lift = 0.12) {
        const [, top, bot, hi, lo] = row(x),
          inside = d > 0 ? hi : lo,
          outer = d > 0 ? top : bot
        const bevel = outer - d * Math.min(10, Math.abs(outer - inside) * 0.24)
        return [x, mix(inside, bevel, t), f * (depth(x) * (1 - 0.23 * t) + lift)]
      }
      function edgeCurve(start, end, fn, width, mat, steps = 90) {
        const path = Array.from({ length: steps + 1 }, (_, k) =>
          facePoint(mix(start, end, k / steps), fn(k / steps), width * 0.25),
        )
        tube(path, width, mat, steps, 5)
      }
      edgeCurve(113, 1010, (t) => 0.921 - 0.055 * Math.sin(t * PI), 0.43, patina)
      edgeCurve(114, 988, (t) => 0.891 - 0.065 * Math.sin(t * PI), 0.245, bright)
      edgeCurve(128, 516, (t) => 0.54 + 0.29 * Math.sin(Math.PI * t) - 0.5 * t, 0.51, bright)
      for (const [cx, len, amplitude] of [
        [552, 58, 0.215],
        [650, 40, 0.19],
        [750, 74, 0.48],
        [838, 39, 0.275],
        [911, 43, 0.245],
      ]) {
        for (const offset of [0, 0.059]) {
          edgeCurve(
            cx - len,
            cx + len,
            (t) => 0.016 + (amplitude + offset) * Math.sin(t * PI) ** 1.65,
            offset ? 0.265 : 0.48,
            offset ? bright : gold,
            44,
          )
        }
        for (let k = -3; k <= 3; k++) {
          const x = cx + k * 3.35,
            y = amplitude + 0.125 - 0.013 * k * k
          tube(
            [facePoint(x, y), facePoint(x + 1.35, y + (k === 0 ? 0.13 : 0.054))],
            k === 0 ? 0.55 : 0.32,
            bright,
            1,
            5,
          )
        }
      }
      for (let i = 0; i < 26; i++) {
        const x = 179 + i * 8.6,
          t = 0.805 - 0.00055 * (x - 179)
        tube([facePoint(x, t), facePoint(x + 2.4, t + 0.043)], 0.34, i % 3 ? gold : bright, 1, 5)
      }
    }
  // Swept quillons and lunar counterweight. Each station pairs the two outlines.
  function crescent(nodes, body, edge, h0) {
    const rows = [],
      ends = [[], []],
      wire = [[], []]
    const curve = (k) =>
      new T.CatmullRomCurve3(
        nodes.map((p) => new V(p[k], p[k + 1], 0)),
        false,
        'catmullrom',
        0.42,
      )
    const l = curve(0),
      r = curve(2)
    for (let i = 0; i <= 64; i++) {
      let a = l.getPoint(i / 64),
        b = r.getPoint(i / 64),
        width = a.distanceTo(b)
      const h = Math.min(h0, width * 0.39)
      function at(t, z) {
        return [mix(a.x, b.x, t), mix(a.y, b.y, t), z * h]
      }
      const u = Math.min(0.21, 6 / width)
      rows.push([
        at(0, 0.07),
        at(u, 0.82),
        at(0.47, 1),
        at(1 - u, 0.78),
        at(1, 0.07),
        at(1, -0.07),
        at(1 - u, -0.78),
        at(0.47, -1),
        at(u, -0.82),
        at(0, -0.07),
        at(0, 0.07),
      ])
      for (const [k, sign] of [1, -1].entries()) {
        if (width > 3) wire[k].push(at(0.47, sign))
        if (width > 6) ends[k].push(at(u, sign * 0.82))
      }
    }
    // Mirrored leaf engraving on the two facets of each crescent.
    const moon = h0 < 14,
      begin = moon ? 10 : 8,
      end = moon ? 56 : 49
    for (const face of [-1, 1])
      for (const bank of [-1, 1]) {
        function onFacet(i, t, lift) {
          const a = face === 1 ? 2 : 7,
            b = a + bank * face
          const q = rows[i][a].map((v, k) => mix(v, rows[i][b][k], t))
          q[2] += face * lift
          return q
        }
        const wire = (fn, rad, alloy) =>
          tube(
            Array.from({ length: end - begin + 1 }, (_, j) => {
              const t = j / (end - begin)
              return onFacet(j + begin, fn(t), rad * 0.27)
            }),
            rad,
            alloy,
            80,
            5,
          )
        wire((t) => 0.87, 0.45, moon ? patina : gold)
        wire((t) => 0.77, 0.24, bright)
        for (const sign of [-1, 1]) {
          wire(
            (t) => 0.42 + sign * 0.291 * Math.sin(t * PI * (moon ? 8 : 7)),
            moon ? 0.32 : 0.53,
            moon ? patina : gold,
          )
        }
        for (let leaf = 0; leaf < (moon ? 8 : 7); leaf++) {
          const i = Math.round(mix(begin, end, (leaf + 0.5) / (moon ? 8 : 7)))
          const pos = onFacet(i, 0.42, 0.18)
          const r = moon
            ? 0.68
            : Math.min(
                1.52,
                0.095 * Math.hypot(rows[i][1][0] - rows[i][2][0], rows[i][1][1] - rows[i][2][1]),
              )
          const bead = new T.OctahedronGeometry(r)
          bead.setIndex(Array.from({ length: bead.attributes.position.count }, (_, i) => i))
          add(bead, bright, pos, [0, 0, leaf * 0.7], true)
        }
      }
    sheet(rows, [edge, body, body, edge, edge, edge, body, body, edge, edge], nodes[0][0] === -117)
    for (const p of wire) tube(p, 0.83, bright, 70)
    for (const p of ends) tube(p, 0.48, gold, 70)
  }
  part = group('Crescent_guard')
  crescent(
    [
      [-117, 46, -97, 42],
      [-93, 137, -44, 100],
      [-46, 175, 6, 106],
      [6, 194, 17, 140],
      [61, 200, 48, 161],
      [119, 192, 93, 171],
      [174, 172, 150, 165],
      [210, 148, 201, 145],
      [231, 131, 230.6, 130.8],
    ],
    steel,
    silver,
    17,
  )
  crescent(
    [
      [-128, -32, -83, -67],
      [-135, -74, -34, -103],
      [-149, -123, -77, -145],
      [-183, -153, -142, -175],
      [-234, -169, -210, -186],
      [-280, -165, -267, -181],
      [-331, -153, -330.4, -153.7],
    ],
    steel,
    silver,
    17,
  )
  for (const f of [1, -1]) {
    for (const [x, y] of [
      [-53, 134],
      [-117, -121],
    ]) {
      const z = f * 17.1
      for (let k = 0; k < 8; k++) {
        const a = (k * PI) / 4,
          len = k % 2 ? 9 : 23
        tube(
          [
            [x + cos(a) * 3, y + sin(a) * 3, z],
            [x + cos(a) * len, y + sin(a) * len, z - f * 3],
          ],
          k % 2 ? 0.53 : 0.74,
          bright,
          3,
        )
      }
      hoop(5, 0.81, bright, x, y, z, false, 24)
      stud(x, y, z, 2.5, 1, gold, 16)
    }
  }
  part = group('Meridian')
  turned(
    [
      [-20, 100],
      [-23, 103],
      [-23, 114],
      [-18, 119],
      [18, 119],
      [23, 114],
      [23, 103],
      [20, 100],
      [-20, 100],
    ],
    patina,
  )
  for (const z of [-19, -12, 0, 12, 19]) hoop(118, z ? 1.7 : 3, gold, 0, 0, z)
  for (const f of [-1, 1]) {
    hoop(102, 2.6, bright, 0, 0, 22 * f)
    hoop(116, 2.4, gold, 0, 0, 22 * f)
    hoop(114.5, 0.65, bright, 0, 0, 24 * f)
    hoop(105, 0.68, gold, 0, 0, 23 * f)
    for (let j = 0; j < 240; j++) {
      let a = (j * tau) / 240,
        l = j % 10 === 0 ? 8 : j % 5 === 0 ? 6.3 : j % 2 === 0 ? 4.5 : 3.1
      add(
        new T.BoxGeometry(l, j % 5 ? 0.67 : 1.45, 0.74),
        j % 5 ? gold : bright,
        [(113 - l / 2) * cos(a), (113 - l / 2) * sin(a), 23.2 * f],
        [0, 0, a],
      )
    }
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2 - 0.115,
        x = cos(a) * 111,
        y = sin(a) * 111
      stud(x, y, f * 21, 13, 11, patina)
      stud(x, y, f * 27, 10, 4, gold)
      hoop(10, 1.6, bright, x, y, 28 * f, false, 40)
      stud(x, y, f * 29, 7.2, 2, dark)
      add(new T.SphereGeometry(5.65, 24, 14).scale(1, 1, 0.66), bright, [x, y, 30 * f])
      add(new T.BoxGeometry(6.1, 1, 0.8), patina, [x, y, 33.45 * f], [0, 0, a + 0.4])
    }
  }
  // Radial ribs and stepped collars on the guard barrel. Two rolled
  // gold saddles run around the blade roots, just above the outer wall.
  for (let j = 0; j < 144; j++) {
    const a = (tau * j) / 144
    if (cos(a) > 0.6 || cos(a) < -0.82) continue
    add(
      new T.BoxGeometry(1.4, j % 4 === 0 ? 2.0 : 1.1, 20),
      j % 4 === 0 ? bright : gold,
      [119 * cos(a), 119 * sin(a), 0],
      [0, 0, a],
    )
  }
  for (let d of [-1, 1]) {
    for (let f of [-1, 1]) {
      const shoulder = []
      for (let k = 0; k <= 32; k++) {
        const a = d * (0.109 + (0.536 * k) / 32)
        shoulder.push([121.1 * cos(a), 121.1 * sin(a), f * 16.4])
      }
      tube(shoulder, 2.15, gold, 56)
      tube(
        shoulder.map(([x, y, z]) => [x * 1.009, y * 1.009, z + f * 1.42]),
        0.62,
        bright,
        56,
      )
      for (const i of [4, 14, 24, 30]) {
        const [x, y, z] = shoulder[i]
        stud(x, y, z, 2.5, 4.62, patina, 20)
        stud(x, y, z + f * 2.48, 1.66, 0.76, bright, 12)
      }
    }
  }
  for (let f of [-1, 1]) {
    for (let j = 0; j < 24; j++) {
      const a = (tau * (j + 0.55)) / 24
      stud(107 * cos(a), 107 * sin(a), f * 23.28, 0.69, 0.77, bright, 10)
    }
    for (let j = 0; j < 4; j++) {
      const a = (j * PI) / 2 - 0.115,
        x = 111 * cos(a),
        y = 111 * sin(a)
      for (let i = 0; i < 20; i++) {
        const b = (i * tau) / 20
        add(new T.SphereGeometry(0.54, 8, 5), bright, [x + 8.32 * cos(b), y + 8.32 * sin(b), f * 29])
      }
    }
  }
  part = group('Black_sun')
  add(new T.SphereGeometry(47.5, 96, 64), voidM)
  for (let i = 0; i < 3; i++) {
    const pivot = group('Orbit_' + (i + 1))
    rings.push(pivot)
    pivot.rotation.z = [-0.15, 1.1, 2.05][i]
    part = group('Gimbal_' + (i + 1), pivot)
    part.rotation.x = [0.69, -0.852, 0.78][i]
    let r = [76, 85, 94][i]
    hoop(r, 2.15, patina)
    hoop(r + 1.55, 0.8, bright)
    hoop(r - 1.55, 0.69, gold)
    for (let j = 0; j < 12; j++) {
      const a = (j * tau) / 12
      add(new T.SphereGeometry(j % 6 ? 1.97 : 3.42, 12, 8), bright, [r * cos(a), r * sin(a), 0])
    }
    if (i === 2)
      for (let k of [-1, 1])
        turned(
          [
            [94, 2.3],
            [101, 2.3],
          ],
          gold,
          true,
          [k === 1 ? 0 : -195, 0, 0],
          20,
        )
  }
  part = group('Leather_grip')
  const radius = (t) => 19.5 + 6 * t + 10 * t ** 5 + 1.7 * cos(2 * PI * t)
  const profile = []
  for (let i = 0; i <= 64; i++) profile.push([-504 + (i * 345) / 64, radius(i / 64) - 1.4])
  turned(profile, hide, true)
  // A continuous raised leather strip with compressed edges and narrow stitched welts.
  const strap = [],
    thread = []
  for (let i = 0; i <= 20 * 36; i++) {
    const t = i / (20 * 36),
      a = -t * 20 * tau
    function wrap(dx, extra) {
      const x = -510 + t * 343 + dx,
        u = T.MathUtils.clamp((x + 504) / 345, 0, 1),
        r = radius(u) + extra
      return [x, cos(a) * r, sin(a) * r]
    }
    strap.push([
      wrap(0, -1.7),
      wrap(1, 0.6),
      wrap(3, 2.4),
      wrap(10, 1.8),
      wrap(15, 0.82),
      wrap(17.15, -1.7),
    ])
    const stitch = wrap(2.3, 2.22)
    if (stitch[0] > -495 && stitch[0] < -184) thread.push(stitch)
  }
  sheet(strap, [dark, hide, hide, hide, hide], true, true)
  tube(thread, 0.63, piping, 1400, 6)
  // Buried stitch ends under tension, with a second fine ply and pierced holes.
  for (let turn = 0; turn < 20; turn++)
    for (let k = 0; k < 18; k++) {
      const t = turn + (k + 0.5) / 18,
        base = -510 + t * 17.15 + 6.1
      if (base < -491 || base > -188) continue
      function pierce(v, ply = 0, dr = 0) {
        const a = -(t + v * 0.0185) * tau,
          x = base + v * 1.14 + ply
        const r = radius((x + 504) / 345) + 2.62 - 0.88 * v ** 4 + dr
        return [x, cos(a) * r, sin(a) * r]
      }
      for (const sign of [-1, 1]) {
        const at = pierce(sign, 0, 0.31)
        add(new T.SphereGeometry(0.84, 7, 4), dark, at)
      }
      const seq = [-1, -0.8, -0.42, 0, 0.42, 0.8, 1]
      tube(
        seq.map((v) => pierce(v)),
        0.415,
        linen,
        7,
        5,
      )
      tube(
        seq.map((v) => pierce(v, 0.37, 0.03)),
        0.19,
        piping,
        7,
        4,
      )
    }
  part = group('Ferrules')
  // A flared throat meets the rear of the barrel.
  turned(
    [
      [-135, 45],
      [-126, 50],
      [-120, 49],
      [-115, 44],
      [-109, 36],
      [-103, 21],
    ],
    dark,
    true,
  )
  for (const [x, r] of [
    [-124, 50],
    [-119, 48],
    [-114, 42],
  ])
    hoop(r, 1.24, gold, x, 0, 0, true, 80)
  turned(
    [
      [-185, 0],
      [-185, 40],
      [-182, 43],
      [-173, 44],
      [-169, 39],
      [-151, 45],
      [-148, 50],
      [-137, 51],
      [-124, 55],
      [-122, 47],
      [-114, 18],
      [-107, 0],
    ],
    patina,
    true,
  )
  turned(
    [
      [-176, 40],
      [-171, 42],
      [-154, 46],
      [-150, 45],
    ],
    gold,
    true,
  )
  turned(
    [
      [-139, 49],
      [-129, 56],
      [-121, 48],
      [-113.5, 18],
    ],
    steel,
    true,
  )
  turned(
    [
      [-537, 0],
      [-537, 15],
      [-534, 19],
      [-524, 23],
      [-507, 24],
      [-502, 27],
      [-496, 25],
      [-494, 0],
    ],
    gold,
    true,
  )
  for (const [x, r, w] of [
    [-183, 41, 2],
    [-178, 43, 2.3],
    [-172, 42, 1.6],
    [-151, 47, 2.2],
    [-146, 51, 2.9],
    [-138, 52, 1.1],
    [-130, 54, 2.4],
    [-527, 22, 2.1],
    [-522, 23, 1.3],
    [-504, 25, 2.6],
    [-497, 25, 1.5],
  ])
    hoop(r, w, bright, x, 0, 0, true, 72)
  for (const [x, r, n] of [
    [-162, 44, 36],
    [-514, 23.6, 24],
  ]) {
    for (let i = 0; i < n; i++) {
      let a = (i * tau) / n
      for (let j of [-1, 1])
        tube(
          [
            [x - 5, r * cos(a + 0.055 * j), r * sin(a + 0.055 * j)],
            [x, (r + 0.45) * cos(a), (r + 0.45) * sin(a)],
            [x + 5, (r + 1.5) * cos(a + 0.055 * j), (r + 1.5) * sin(a + 0.055 * j)],
          ],
          0.86,
          i % 2 ? bright : patina,
          4,
          6,
        )
    }
  }
  part = group('Lunar_pommel')
  crescent(
    [
      [-533, 42, -533.6, 41.6],
      [-558, 45, -550, 34],
      [-584, 37, -564, 22],
      [-604, 14, -574, 6],
      [-608, -10, -575, -11],
      [-600, -34, -571, -33],
      [-578, -53, -561, -47],
      [-545, -58, -545, -57.5],
    ],
    gold,
    bright,
    10,
  )
  stud(-555, -1, 0, 14, 4, dark)
  turned(
    [
      [-12, 13],
      [-12, 20],
      [-9, 23],
      [9, 23],
      [12, 20],
      [12, 13],
      [-12, 13],
    ],
    patina,
    false,
    [-555, -1, 0],
    64,
  )
  for (let f of [-1, 1]) {
    hoop(20, 2.1, bright, -555, -1, 11 * f, false, 64)
    hoop(14, 1.25, gold, -555, -1, 12 * f, false, 64)
  }
  for (const f of [-1, 1]) {
    const point = (a, r, z) => [-555 + r * cos(a), -1 + r * sin(a), f * z]
    for (let i = 0; i < 36; i++) {
      const a = (i * tau) / 36
      tube([point(a, 15.6, 12.1), point(a + 0.041, 18.3, 12.1)], 0.46, i % 3 ? gold : bright, 1, 5)
    }
    add(new T.SphereGeometry(12.76, 36, 18).scale(1, 1, 0.61), steel, point(0, 0, 5.1), [0, 0, 0], true)
    for (let i = 0; i < 8; i++) {
      const a = (i * PI) / 4
      tube(
        [1, 3, 5, i % 2 ? 6.5 : 10.8].map((r) =>
          point(a, r, 5.15 + 7.79 * Math.sqrt(1 - (r / 12.76) ** 2)),
        ),
        0.48,
        bright,
        8,
        5,
      )
    }
    stud(-555, -1, f * 13, 2, 0.94, gold)
  }
  for (const { part, m, list } of batch.values()) {
    const g = list.length === 1 ? list[0] : mergeGeometries(list)
    if (m === hide) {
      // Dark, pinched seams fade to burnished ridges along the helical wrap.
      const a = g.attributes.position,
        c = new Float32Array(a.count * 3)
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i),
          y = a.getY(i),
          z = a.getZ(i)
        const winding = (x + 510) / 17.15 + Math.atan2(z, y) / tau
        const u = winding - Math.floor(winding)
        const shade =
          0.28 +
          0.72 * T.MathUtils.smoothstep(u, 0, 0.143) * (1 - 0.76 * T.MathUtils.smoothstep(u, 0.64, 1))
        const wear = Math.exp(-(((u - 0.186) * 12) ** 2))
        const ends = 0.38 + 0.62 * T.MathUtils.smoothstep(Math.min(x + 494, -185 - x), 0, 17)
        c.set(
          [
            0.55 * shade * ends * (1 + wear * 0.81),
            0.55 * shade * ends * (1 + wear * 0.53),
            0.55 * shade * ends * (1 + wear * 0.18),
          ],
          i * 3,
        )
      }
      m.vertexColors = true
      g.setAttribute('color', new T.BufferAttribute(c, 3))
    }
    const mesh = new T.Mesh(g, m)
    mesh.name = part.name + '_' + m.name.replaceAll(' ', '_')
    part.add(mesh)
    if (list.length > 1) list.forEach((t) => t.dispose())
  }
  return { root, blade, rings, steel, silver, line, voidM, gold, bright, rim }
}
