import * as T from 'three'
import male from './maleHand.json'
import female from './femaleHand.json'
import diffuse from './skin_diffuse.png'
import normal from './skin_NRM.png'
const vec = (...p) => new T.Vector3(...p)
const clip = (x) => Math.max(0, Math.min(1, x))
const exp = Math.exp,
  s = Math.sin,
  c = Math.cos
export const bases = { male, female }
export const tones = ['#fffbf5', '#e9c3a5', '#c49a82', '#a47561', '#845641', '#5f412f']
let textures = {},
  cache = {}
export async function initMaps() {
  await Promise.all(
    [
      ['albedo', diffuse],
      ['normal', normal],
    ].map(async ([k, src]) => {
      let t = await new T.TextureLoader().loadAsync(src)
      t.anisotropy = 8
      if (k === 'albedo') t.colorSpace = T.SRGBColorSpace
      textures[k] = t
    }),
  )
}
function sub(d, faces, uvMode) {
  let n = d.length,
    L = d[0].length,
    one = () => new Float64Array(L),
    mix = (out, a, s) => {
      for (let k = 0; k < L; k++) out[k] += a[k] * s
      return out
    }
  let verts = d.map(() => one()),
    fc = [],
    edge = [],
    per = d.map(() => []),
    edges = d.map(() => []),
    boundary = d.map(() => []),
    eMap = new Map(),
    eid = []
  faces.forEach((f, j) => {
    let center = one(),
      idx = []
    f.forEach((a, i) => {
      let b = f[(i + 1) % 4],
        key = Math.min(a, b) * n + Math.max(a, b)
      if (!eMap.has(key)) {
        let offset = edge.length
        eMap.set(key, offset)
        edge.push({ a, b, neighbors: [] })
        edges[a].push(b)
        edges[b].push(a)
      }
      let ix = eMap.get(key)
      idx.push(ix)
      edge[ix].neighbors.push(j)
      per[a].push(j)
      mix(center, d[a], 0.25)
    })
    fc.push(center)
    eid.push(idx)
  })
  const mid = edge.map(({ a, b, neighbors: f }) => {
    if (f.length < 2) {
      boundary[a].push(b)
      boundary[b].push(a)
    }
    let p = one()
    if (f.length === 2 && !uvMode) {
      mix(p, d[a], 0.25)
      mix(p, d[b], 0.25)
      mix(p, fc[f[0]], 0.25)
      mix(p, fc[f[1]], 0.25)
    } else {
      mix(p, d[a], 0.5)
      mix(p, d[b], 0.5)
    }
    return p
  })
  for (let i = 0; i < n; i++) {
    let nn = edges[i],
      N = nn.length,
      bd = boundary[i],
      r = verts[i]
    if (uvMode || !N) {
      mix(r, d[i], 1)
      continue
    }
    if (bd.length) {
      mix(r, d[i], 0.75)
      for (let a of bd) mix(r, d[a], 0.25 / bd.length)
      continue
    }
    mix(r, d[i], (N - 2) / N)
    for (let j of per[i]) mix(r, fc[j], 1 / (N * N))
    for (let a of nn) mix(r, d[a], 1 / (N * N))
  }
  let nf = []
  faces.forEach((f, j) => {
    for (let k = 0; k < 4; k++)
      nf.push([f[k], n + eid[j][k], n + edge.length + j, n + eid[j][(k + 3) % 4]])
  })
  return [verts.concat(mid, fc), nf]
}
export function topology(sex, lod) {
  let key = sex + lod
  if (cache[key]) return cache[key]
  let a = bases[sex],
    p = a.p.map((q, i) => {
      let x = new Float64Array(21)
      x.set(q)
      a.j[i].forEach((k, j) => (x[k + 3] += a.w[i][j]))
      return x
    }),
    uv = a.uv
  let f = a.faces.map((v) => v.slice(0, 4)),
    fu = a.faces.map((v) => v.slice(4))
  for (let pass = 0; pass < lod; pass++) {
    ;[p, f] = sub(p, f, false)
    ;[uv, fu] = sub(uv, fu, true)
  }
  let nb = p.map(() => new Set()),
    norm = p.map(() => vec()),
    faces = [],
    index = [],
    lookup = new Map(),
    pairs = []
  for (let j = 0; j < f.length; j++) {
    let ids = f[j],
      u = fu[j],
      r = ids.map((i) => vec().fromArray(p[i]))
    let n = r[2].clone().sub(r[0]).cross(r[3].clone().sub(r[1]))
    let strip = ids.map((i, k) => {
      norm[i].add(n)
      nb[i].add(ids[(k + 1) % 4])
      nb[i].add(ids[(k + 3) % 4])
      let key = i * uv.length + u[k]
      if (!lookup.has(key)) {
        lookup.set(key, pairs.length)
        pairs.push([i, u[k]])
      }
      return lookup.get(key)
    })
    faces.push(strip)
    index.push(strip[0], strip[1], strip[2], strip[2], strip[3], strip[0])
  }
  let attr = p.map((a, i) => {
    let n = norm[i].normalize(),
      v = vec().fromArray(a),
      sum = vec()
    for (let j of nb[i]) sum.add(vec().fromArray(p[j]))
    let cavity = sum.divideScalar(nb[i].size).sub(v).dot(n)
    let sorted = Array.from({ length: 18 }, (_, k) => k)
        .sort((x, y) => a[y + 3] - a[x + 3])
        .slice(0, 4),
      w = sorted.map((k) => a[k + 3]),
      tot = w.reduce((a, b) => a + b)
    // Localize the thumb's flexion zones. Wide linear blends across the
    // knuckles otherwise compress the pad when it closes around a handle.
    if ((sorted[0] >= 3 && sorted[0] <= 5) || (sorted[0] === 2 && sorted[1] === 3)) {
      const strength = sorted[0] === 5 || sorted[1] === 5 ? 1.64 : 1.31
      w = w.map((value) => Math.pow(value, strength))
      tot = w.reduce((sum, n) => sum + n, 0)
    }
    let [x, y, z] = a,
      top = clip(n.y * 2.5) * clip((z + 110) / 30) * clip((152 - z) / 55)
    let vein = 0
    for (let k = 0; k < 4; k++) {
      let t = (z + 90) / 180,
        X = (k * 20 - 33) * (1 - 0.27 * t) + 3.6 * s(z * 0.067 + k) + 1.5 * s(k * 7 + z * 0.13) - 3 * t
      vein += exp(-(((x - X) / (1.5 + 0.45 * s(z * 0.1))) ** 2)) * top * (0.45 + 0.24 * s(k + z * 0.032))
    }
    let ao = 1 - clip(Math.max(0, cavity) * 0.28 * (1 + lod)) * 0.46
    return { n, v, vein, ao, id: sorted, wt: w.map((v) => v / tot) }
  })
  cache[key] = { faces, index, pairs, attr, uv }
  return cache[key]
}
function weave(type) {
  let cv = document.createElement('canvas')
  cv.width = cv.height = 256
  let ctx = cv.getContext('2d'),
    img = ctx.createImageData(256, 256),
    seed = 29
  for (let i = 0; i < 65536; i++) {
    let u = i % 256,
      v = i >> 8
    seed = Math.imul(seed, 48271) >>> 0
    let z = type === 1 ? 0.08 : 0.29,
      dx = z * (s(1.57 * u) + (seed / 4294967296 - 0.5)),
      dy = z * (c(1.57 * v) + s(0.393 * (u + v)) * 0.63)
    img.data.set([128 + dx * 120, 128 + dy * 120, 255 - 46 * (dx * dx + dy * dy), 255], 4 * i)
  }
  ctx.putImageData(img, 0, 0)
  let tex = new T.CanvasTexture(cv)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(5, 4)
  return tex
}
export function skinGeometry(sex, lod, side, glove, tone) {
  let { pairs, attr, uv, index } = topology(sex, lod)
  let p = [],
    n = [],
    u = [],
    j = [],
    w = [],
    colors = [],
    idx = side === 1 ? index : index.slice().reverse()
  const bare = glove === 0,
    med = glove === 1,
    work = glove === 2
  let base = new T.Color(tones[tone]),
    light = new T.Color(0xffe3ca)
  for (let [i, h] of pairs) {
    let { v, n: norm, vein, ao, id, wt } = attr[i]
    let [x, y, z] = v.toArray(),
      hand = clip((24 - z) / 3),
      back = clip(0.6 + norm.y * 1.4),
      joint = id[0],
      seg = (joint - 3) % 3
    let palm = clip(-norm.y * 1.75),
      fold = clip(ao - 0.23) * 0.22 + 0.803
    let offset = bare
      ? 0.66 * vein
      : hand * ((med ? 0.66 : work ? 1.9 : 1.51) + (med ? 0.33 : 1.9) * clip((1 - ao) * 5))
    let crease = 0
    if (joint >= 3) {
      let co = bases[sex].base[joint],
        direction = vec(...bases[sex].end[joint]).sub(vec(...co))
      let along = v
        .clone()
        .sub(vec(...co))
        .dot(direction.clone().normalize())
      let dd = Math.min(Math.abs(along), Math.abs(direction.length() - along))
      crease = Math.exp(-dd * dd * 0.15) * (0.59 + 0.39 * c(dd * 2 + x * 0.34))
    }
    let q = v.clone().addScaledVector(norm, offset + (bare ? -0.36 * crease : 0))
    // Preserve the rounded side walls, with a softer taper into the nail.
    const thumbWeight = wt.reduce((sum, v, i) => sum + (id[i] >= 3 && id[i] <= 5 ? v : 0), 0)
    if (thumbWeight > 0) {
      const u = wt[id.indexOf(5)] || 0
      const ridge = 0.72 + 0.54 * u
      q.addScaledVector(norm, thumbWeight * ridge * (sex === 'female' ? 0.88 : 1) * (bare ? 1 : 0.72))
    }
    // Broad tendon ridges taper out under the cuff and at the knuckle line.
    let tendon = 0
    if (bare && z > -108 && z < 52 && norm.y > 0) {
      const m = sex === 'female' ? 0.89 : 1
      const l = clip((-z + 45) / 135)
      for (let k = 0; k < 4; k++) {
        const from = (k - 1.7) * 6 * m,
          to = bases[sex].base[6 + k * 3][0]
        const dx = (x - from * (1 - l) - to * l) / 3.3
        tendon += Math.exp(-dx * dx) * Math.sin(l * Math.PI) * clip(norm.y * 1.5)
      }
      q.y += 0.82 * tendon
    }
    p.push(side * q.x * 0.001, q.y * 0.001, q.z * 0.001)
    n.push(norm.x * side, norm.y, norm.z)
    u.push(...uv[h])
    j.push(...id.map((k, i) => (wt[i] === 0 ? 0 : k)))
    w.push(...wt)
    let nail = joint >= 3 && seg === 2 && back > 0.24 && q.z < -109
    let color = base.clone()
    if (bare || hand < 1) {
      color.lerp(light, palm * clip((87 - z) / 96) * (0.05 + 0.014 * tone))
      if (!bare) color.multiply(new T.Color(0xd9a583))
      if (nail) color.lerp(light, 0.06 * tone * back)
      color.r *= 1 - 0.17 * vein
      color.b *= 1 + 0.089 * vein
      const warmth = clip(crease * 0.55 + (joint >= 3 ? 0.22 : 0) + Math.max(0, 0.85 - ao))
      color.g *= 1 - 0.05 * warmth
      color.b *= 1 - 0.037 * warmth
      color.multiplyScalar(ao * (1 - crease * 0.099) * (1 + 0.028 * tendon))
    } else {
      let shade = med ? 0x2994b6 : work ? 0xb77839 : 0x293337
      color.set(shade)
      if (!med) {
        let padColor = new T.Color(work ? 0x453128 : 0x13191c),
          target = palm
        if (seg === 2 && joint > 2) target = Math.max(target, 0.94)
        if (joint === 3 || joint === 4) target = Math.max(target, 0.5)
        color.lerp(padColor, target)
      }
      color.multiplyScalar(fold * (0.92 + Math.sin(y * 3 + z * 2 + x * 0.47) * 0.03))
    }
    colors.push(clip(color.r), clip(color.g), clip(color.b))
  }
  let geo = new T.BufferGeometry()
  for (let [key, val, size] of [
    ['position', p, 3],
    ['normal', n, 3],
    ['color', colors, 3],
    ['uv', u, 2],
    ['skinWeight', w, 4],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(val, size))
  geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(j, 4))
  geo.setIndex(idx)
  if (!textures['weave' + glove]) textures['weave' + glove] = weave(glove)
  let material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: bare ? 0.487 : med ? 0.405 : 0.74,
    map: bare ? textures.albedo : null,
    normalMap: bare ? textures.normal : textures['weave' + glove],
    normalScale: new T.Vector2(bare ? 0.965 : 0.78, bare ? 0.965 : 0.78),
    side: T.FrontSide,
  })
  material.name = ['Skin • Aksel', 'Nitrile', 'Split leather', 'Cordura'][glove]
  geo.computeTangents()
  // Tangents remain consistent across mirrored UV islands.
  return { geo, material }
}
