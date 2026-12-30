import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
const P = Math.PI,
  A = 2 * P,
  s = Math.sin,
  c = Math.cos,
  v = (...a) => new T.Vector3(...a)
export function node(parent, name, ...xyz) {
  let g = new T.Group()
  g.name = name
  if (xyz.length) g.position.set(...xyz)
  parent?.add(g)
  return g
}
export function surface(name, color, roughness = 0.44, metalness = 0.0, props = {}) {
  let m = new T.MeshStandardMaterial({ color, roughness, metalness, ...props })
  m.name = name
  return m
}
export function mesh(parent, mat, geometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  let obj = new T.Mesh(geometry, mat)
  obj.name = mat.name
  obj.position.set(x, y, z)
  obj.rotation.set(rx, ry, rz, 'YXZ')
  parent?.add(obj)
  return obj
}
export function bevel(g, m, x, y, z, w, h, d, r, ...a) {
  return mesh(
    g,
    m,
    r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
    x,
    y,
    z,
    ...a,
  )
}
export function disk(g, m, x, y, z, r, h, rx = 0, rz = 0, r2 = r, n = 36) {
  return mesh(g, m, new T.CylinderGeometry(r2, r, h, n), x, y, z, rx, 0, rz)
}
export function ell(g, m, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0, n = 16) {
  return mesh(
    g,
    m,
    new T.SphereGeometry(1, n, Math.max(6, (n * 0.625) | 0)).scale(w, h, d),
    x,
    y,
    z,
    rx,
    ry,
    rz,
  )
}
export function lathe(g, m, x, y, z, profile, n = 48) {
  return mesh(
    g,
    m,
    new T.LatheGeometry(
      profile.map(([r, y]) => new T.Vector2(r, y)),
      n,
    ),
    x,
    y,
    z,
  )
}
export function rim(g, m, x, y, z, r, t, rx = P / 2) {
  return mesh(g, m, new T.TorusGeometry(r, t, 8, 44), x, y, z, rx)
}
export function line(g, m, p, r, n = 16, segs = 9) {
  return mesh(g, m, new T.TubeGeometry(new T.CatmullRomCurve3(p.map((q) => v(...q))), n, r, segs, false))
}
export function face(g, m, x, y, z, w, h, rx = 0) {
  return mesh(g, m, new T.PlaneGeometry(w, h), x, y, z, rx)
}
export function texture(name, w, h, draw, shine = 0) {
  let cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  let b = cv.getContext('2d')
  draw(b, w, h)
  let map = new T.CanvasTexture(cv)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return surface(name, 0xffffff, 0.31, 0, {
    map,
    emissiveMap: shine ? map : null,
    emissive: 0xffffff,
    emissiveIntensity: shine,
  })
}
export function txt(b, t, x, y, n, col, style = 'bold', align = 'center') {
  b.font = style + ' ' + n + 'px Arial'
  b.textAlign = align
  b.textBaseline = 'middle'
  b.fillStyle = col
  b.fillText(t, x, y)
}
export function batch(g) {
  let sets = new Map()
  for (let o of [...g.children])
    if (o.isMesh) {
      let m = o.material
      if (!sets.has(m)) sets.set(m, [])
      o.updateMatrix()
      let geom = o.geometry.clone()
      if (!geom.index) geom.setIndex(Array.from({ length: geom.attributes.position.count }, (_, i) => i))
      geom.applyMatrix4(o.matrix)
      geom.clearGroups()
      sets.get(m).push(geom)
      g.remove(o)
      o.geometry.dispose()
    }
  for (let [m, h] of sets) {
    let b = mergeGeometries(h)
    b.normalizeNormals()
    mesh(g, m, b)
    for (let a of h) a.dispose()
  }
  return g
}
export function loft(g, m, sections, N = 32, sculpt = null) {
  let vs = [],
    uv = [],
    idx = []
  for (let [j, [y, w, d, z = 0, x = 0]] of sections.entries())
    for (let i = 0; i <= N; i++) {
      let a = (i / N) * A,
        point = v(x + w * s(a), y, z + d * c(a))
      if (sculpt) sculpt(point, a, j)
      vs.push(point.x, point.y, point.z)
      uv.push(i / N, j / (sections.length - 1))
      if (i < N && j < sections.length - 1) {
        let k = j * (N + 1) + i
        idx.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1)
      }
    }
  let geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vs, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  let norm = geo.attributes.normal
  for (let j = 0; j < sections.length; j++) {
    let i = j * (N + 1),
      n = v()
        .fromBufferAttribute(norm, i)
        .add(v().fromBufferAttribute(norm, i + N))
        .normalize()
    for (let k of [i, i + N]) norm.setXYZ(k, n.x, n.y, n.z)
  }
  return mesh(g, m, geo)
}
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
