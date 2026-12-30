import * as T from 'three'
import {
  node,
  surface,
  mesh,
  bevel,
  disk,
  ell,
  lathe,
  rim,
  line,
  face,
  texture,
  txt,
  batch,
  loft,
} from './atelier.js'
const P = Math.PI,
  A = P * 2,
  s = Math.sin,
  c = Math.cos,
  v = (...p) => new T.Vector3(...p)
function textile(name, col, leather = false) {
  let m = texture(name, 256, 256, (b, w, h) => {
    let x = b.createImageData(w, h),
      seed = 287
    for (let i = 0; i < w * h; i++) {
      let u = i % w,
        t = i >> 8
      seed = Math.imul(seed, 16807) >>> 0
      let k = leather
        ? 202 + 18 * s(0.098 * u + c(0.2 * t)) + (28 * seed) / 4294967296
        : 212 + 17 * s(P * 0.5 * (u + t)) + 12 * c(P * 0.25 * (u - t)) + (14 * seed) / 4294967296
      x.data.set([k, k, k, 255], i * 4)
    }
    b.putImageData(x, 0, 0)
  })
  m.map.wrapS = m.map.wrapT = T.RepeatWrapping
  m.map.repeat.set(3, 2)
  m.roughness = leather ? 0.41 : 0.78
  m.color.set(col)
  m.userData.ownTexture = true
  return m
}
export function dress(cfg, side, bones, src) {
  let { sex, glove, sleeve, accessory } = cfg
  const sc = sex === 'male' ? 1 : 0.89
  let coal = surface('Vulcanised rubber', 0x111617, 0.62),
    gun = surface('Bead blasted steel', 0x4f5657, 0.34, 0.69),
    metal = surface('Stainless rim', 0xbfc2bf, 0.26, 0.84),
    ivory = surface('Ivory', 0xf2eee1),
    accent = surface('Rescue orange', 0xfc6623, 0.47),
    ink = surface('Matt ink', 0x18272a, 0.53),
    strap = textile('Nylon', 0x222729),
    seam = surface('Lock stitch', 0xb6ac8c, 0.66)
  let list = []
  function add(parent, name, offset = 0, scale = sc) {
    let g = node(parent, name + '_' + (side > 0 ? 'R' : 'L'), 0, 0, -offset * 0.001)
    g.scale.setScalar(0.001 * scale)
    list.push(g)
    return g
  }
  const fore = add(bones[0], 'Apparel', src.base[0][2]),
    tw = add(bones[1], 'Wristwear', src.base[1][2])
  function band(g, m, Z, w, rx, ry, lift = 1.8, ridge = 0, x = 0) {
    let a = [
      [Z - w / 2, rx - lift, ry - lift],
      [Z - w / 2, rx - 0.55, ry - 0.55],
      [Z - w / 2 + 0.84, rx, ry],
      [Z + w / 2 - 0.84, rx + 0.4, ry + 0.4],
      [Z + w / 2, rx - 0.3, ry - 0.3],
      [Z + w / 2, rx - lift, ry - lift],
      [Z - w / 2, rx - lift, ry - lift],
    ]
    let b = loft(g, m, a, 72, (p, t, i) => {
      if (i === 2 || i === 3) {
        p.z += ridge * s(t * 24) * c(t)
        p.x += ridge * s(t * 24) * s(t)
      }
    })
    b.rotation.x = P / 2
    b.position.x = x
  }
  if (glove) {
    let m =
      glove === 1
        ? surface('Rolled nitrile', 0x1e87ac, 0.54)
        : glove === 2
          ? textile('Leather binding', 0x804325, true)
          : strap
    band(tw, m, 13, 26, 29.1, 24.7, 8)
    if (glove === 1) {
      band(tw, m, 25, 4.1, 30.4, 25.9, 4)
      band(tw, m, 6, 3.3, 29.7, 25.1, 3)
    } else {
      band(tw, coal, 1, 4.6, 30.11, 25.2, 3)
      band(tw, coal, 25, 4.6, 30.2, 25.7, 3)
      bevel(tw, m, 0, 24.3, 12, 32, 4, 21, 1.7)
      bevel(tw, coal, 0, 26.5, 12, 25, 1.7, 13, 0.8)
      for (let i = 0; i < 3; i++)
        bevel(tw, i === 2 ? ivory : accent, -6 + i * 5, 27.49, 12, 2, 0.54, 8, 0.2, 0, 0.38)
      // Separate dorsal plates with curved profiles and split finger protection.
      let hand = add(bones[2], 'Dorsal', 0, sc)
      const panel = textile('Shell', glove === 2 ? 0xb77839 : 0x404949, true)
      let mid = glove === 2 ? 0x5c3926 : 0x232b2e
      let pad = surface('Grip armour', mid, 0.41)
      for (let k = 0; k < 4; k++) {
        let i = 6 + 3 * k,
          p = v(...src.base[i]).multiplyScalar(1 / sc)
        let y = [1.2, 6.5, 6.3, 2.3][k]
        let cap = node(hand, 'MCP ' + k, p.x * side, y, p.z + 7)
        cap.rotation.y = side * [-0.184, 0.01, 0.117, 0.223][k]
        ell(cap, coal, 0, -0.3, 0, [11.1, 10.8, 10.1, 9.38][k], 4.8, 15.8, 0, 0, 0, 20)
        ell(cap, panel, 0, 0.95, 0, [10.1, 9.8, 9.1, 8.3][k], 4.97, 14, 0, 0, 0, 20)
        for (let j = -1; j <= 1; j++)
          bevel(cap, pad, 0, 5.77 - 0.18 * j * j, 3.52 * j, 11, 0.71, 1.21, 0.31)
        batch(cap)
        for (let seg = 0; seg < 2; seg++) {
          let base = i + seg,
            a = v(...src.base[base]),
            b = v(...src.end[base]),
            delta = b.sub(a),
            length = delta.length() / sc,
            dir = delta.normalize()
          dir.x *= side
          let bone = add(bones[base], 'Phalanx_' + k + '_' + seg, 0, sc)
          bone.quaternion.setFromUnitVectors(v(0, 0, -1), dir)
          let width = [16.1, 17.1, 16.1, 14][k] - (seg ? 2 : 0)
          let thick = width * 0.5 + (seg ? 0.15 : 1.25)
          ell(bone, pad, 0, thick, -length * 0.51, width * 0.5, 2.74, length * 0.348, 0, 0, 0, 18)
          for (let j = -1; j <= 1; j++)
            bevel(
              bone,
              panel,
              0,
              thick + 2.39 - j * j * 0.23,
              -length * 0.51 + j * 3.7,
              width * 0.61,
              1,
              1.7,
              0.48,
            )
        }
      }
      const patch = node(hand, 'Crest_' + (side > 0 ? 'R' : 'L'), -2 * side, 14, -50)
      patch.rotation.set(-0.196, 0, -0.048 * side)
      bevel(patch, pad, 0, -1.2, 0, 42, 6.4, 23, 2.1)
      bevel(patch, coal, 0, 2, 0, 34, 1.7, 16, 0.8)
      for (let i = -1; i <= 1; i++)
        bevel(patch, i === 0 ? accent : ivory, 6 * i, 3, 0, 2.9, 0.72, 10, 0.3, 0, 0.38)
      for (let j of [-1, 1])
        for (let i = -4; i <= 4; i++)
          bevel(patch, glove === 2 ? seam : gun, i * 3.6, 1.99, j * 9.5, 2.1, 0.5, 0.5, 0.21)
      batch(patch)
    }
  }
  let bandZ = glove ? 49 : 29
  if (accessory === 1) {
    let radius = glove ? 29 : 26
    band(tw, strap, bandZ, 24, radius + 3, radius, 5, 0.39)
    for (let j of [-1, 1]) band(tw, coal, bandZ + 10.2 * j, 2.2, radius + 3.6, radius + 0.51, 2)
    let clock = node(tw, 'Field watch', 0, radius, bandZ)
    disk(clock, gun, 0, 1.2, 0, 22.3, 7.6, 0, 0, 22.3, 64)
    rim(clock, metal, 0, 5.1, 0, 19.9, 1.24)
    disk(clock, coal, 0, 5.5, 0, 18.9, 1, 0, 0, 18.9, 64)
    for (let j = 0; j < 60; j++) {
      let a = (j * A) / 60,
        r = j % 5 ? 17.6 : 16.66
      bevel(
        clock,
        j % 5 ? gun : ivory,
        s(a) * r,
        6.14,
        c(a) * r,
        j % 5 ? 0.32 : 1.19,
        0.26,
        j % 5 ? 1.2 : 2.9,
        0,
        0,
        a,
      )
    }
    for (let q of [-1, 1]) {
      disk(clock, gun, q * 22.7, 1.8, 0, 2.77, 3.4, 0, P / 2)
      for (let k of [-1, 1]) bevel(clock, metal, q * 15, 1, k * 15, 5, 7, 6, 1.21)
    }
    for (let [a, h, w, m] of [
      [2.01, 11, 1.48, ivory],
      [3.99, 14, 0.89, ivory],
      [0.46, 15.7, 0.49, accent],
    ])
      bevel(clock, m, (s(a) * h) / 2, 6.47, (c(a) * h) / 2, w, 0.35, h, 0.14, 0, a)
    disk(clock, accent, 0, 6.8, 0, 1.41, 1)
    let logo = texture('Watch dial', 256, 96, (b, w, h) => {
      b.fillStyle = '#101517'
      b.fillRect(0, 0, w, h)
      txt(b, 'M T S K', 128, 49, 50, '#ffffff')
    })
    logo.userData.ownTexture = true
    face(clock, logo, 0, 6.15, 7.4, 11, 4.125, -P / 2)
    batch(clock)
  }
  if (accessory === 2) {
    for (let i = 0; i < 3; i++)
      band(tw, i === 1 ? accent : strap, bandZ + (i - 1) * 5, 4.8, 30.6, glove ? 28 : 25, 6, 0.62)
    bevel(tw, gun, 0, glove ? 28 : 25, bandZ, 19, 4.6, 16, 1.8)
    bevel(tw, ivory, 0, glove ? 30.6 : 27.6, bandZ, 14, 0.6, 2, 0.19)
    bevel(tw, ivory, 0, glove ? 30.6 : 27.6, bandZ, 2, 0.6, 12, 0.19)
  }
  let start = accessory ? bandZ + 28 : glove ? 31 : 14
  if (sleeve) {
    let col = [0, 0x233545, 0x59614a, 0xe8ebe9][sleeve],
      cloth = textile('Sleeve', col)
    let binding = textile('Rib knit', new T.Color(col).multiplyScalar(0.535))
    let edge = 24.4 + start * 0.14
    band(fore, binding, start + 12, 23, edge + 4, edge + 2, 6, 0.75)
    for (let j = 0; j < 3; j++)
      band(fore, binding, start + 4.6 + j * 6.1, 2.4, edge + 4.51, edge + 2.64, 2, 0.266)
    let sect = [
      [start + 18, edge, edge - 1],
      [start + 22, edge + 4, edge + 1],
      [start + 27, edge + 8, edge + 5],
      [start + 37, edge + 10, edge + 8],
      [start + 44, edge + 7, edge + 6],
    ]
    let last = sex === 'male' ? 212 : 221
    for (let z = start + 50; z <= last; z += cfg.lod === 2 ? 3 : 5)
      sect.push([z, 35 + z * 0.077, 32.3 + z * 0.08])
    sect.push([last + 1, 51, 49], [last + 5, 47, 45], [last + 5, 0.15, 0.15])
    const sculpt = (p, a, i) => {
      let l = p.y,
        wave = s(a * 6 + l * 0.095) + 0.62 * s(3 * a - l * 0.16) + 0.54 * c(8 * a + l * 0.145),
        flute = 1.9 * s(l * 0.31 + 2.52 * s(a * 2 + l * 0.039))
      let v =
        i === sect.length - 1 ? 0 : (wave * 1.4 + flute * 0.68) * Math.min(1, (last + 5 - l) * 0.11)
      p.x += v * s(a) - Math.max(0, l - 130) * 0.083 * side
      p.z += v * c(a)
    }
    let layer = loft(fore, cloth, sect, 80, sculpt)
    layer.rotation.x = P / 2
    if (sleeve === 2) {
      for (let [i, m] of [
        [0, accent],
        [1, ivory],
      ]) {
        let k = sect.findIndex((row) => row[0] >= last - 59 + i * 19)
        let stripe = sect.slice(k, k + (cfg.lod === 2 ? 5 : 3)).map(([z, w, r]) => [z, w + 0.5, r + 0.5])
        let band = loft(fore, m, stripe, 80, (p, a, j) => sculpt(p, a, j + k))
        band.rotation.x = P / 2
      }
    }
  } else {
    const end = src.base[0][2]
    const body = bones[0].parent,
      p = body.geometry.attributes.position,
      pts = [],
      seen = new Set()
    for (let i = 0; i < p.count; i++)
      if (Math.abs(p.getZ(i) * 1000 - end) < 0.05) {
        let x = (p.getX(i) * 1000) / sc,
          y = (p.getY(i) * 1000) / sc,
          k = x + ',' + y
        if (!seen.has(k)) pts.push(new T.Vector2(x, y))
        seen.add(k)
      }
    pts.sort((p, q) => Math.atan2(p.y, p.x) - Math.atan2(q.y, q.x))
    mesh(fore, ink, new T.ShapeGeometry(new T.Shape(pts)), 0, 0, end / sc)
  }
  for (let g of list) batch(g)
  return list
}
