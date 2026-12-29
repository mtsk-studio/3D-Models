import { fixture } from './Obstacles.mjs'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
export function createHall(models) {
  const root = new T.Group(),
    bound = [],
    parts = [],
    warm = [],
    half = Math.PI / 2
  function cube(x, y, z, w, h, d, c, lit = false) {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z),
      cols = []
    for (let i = 0; i < 24; i++) cols.push(...new T.Color(c).toArray())
    g.setAttribute('color', new T.Float32BufferAttribute(cols, 3))
    ;(lit ? warm : parts).push(g)
  }
  function label(word, x, y, z, w, h, ry, bg = '#263843', fg = '#fff', floor = false) {
    const canvas = document.createElement('canvas')
    canvas.width = 768
    canvas.height = 192
    const c = canvas.getContext('2d')
    c.fillStyle = bg
    c.fillRect(0, 0, 768, 192)
    c.fillStyle = fg
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold 130px Arial'
    c.fillText(word, 384, 105, 710)
    const tex = new T.CanvasTexture(canvas)
    tex.colorSpace = T.SRGBColorSpace
    tex.anisotropy = 8
    const obj = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex }))
    obj.position.set(x, y, z)
    obj.rotation.y = ry
    if (floor) obj.rotateX(-half)
    root.add(obj)
  }
  function prop(name, x, z, r = 0, y = 0) {
    fixture(bound, name, x, z, r, y)
    let o = models[name].clone()
    o.position.set(x, y, z)
    o.rotation.set(0, r, 0)
    root.add(o)
  }
  const steel = 0x364755,
    slate = 0x637887,
    orange = 0xf8a40e,
    white = 0xe9edef
  for (let s of [-1, 1]) {
    cube(0, 3.6, s * 9.09, 24.21, 7.2, 0.18, 0xb8c0c1)
    cube(0, 0.71, s * 8.981, 24.2, 1.42, 0.06, slate)
    cube(s * 12.09, 3.61, 0, 0.18, 7.22, 18.02, 0xbac3c7)
    cube(s * 11.974, 0.712, 0, 0.06, 1.421, 18, slate)
    cube(s * 11.936, 1.49, 0, 0.036, 0.084, 18, orange)
    for (let j = -1; j <= 1; j++) {
      const z = j * 5.62
      bound.push([s * 11.86, 2, z, 0.245, 4, 4.32, 0, 'Loading door'])
      cube(s * 11.87, 2, z, 0.114, 4, 4.38, steel)
      cube(s * 11.793, 1.902, z, 0.078, 3.805, 4, 0x8998a0)
      for (let i = 0; i < 17; i++) cube(s * 11.746, 0.19 + i * 0.212, z, 0.022, 0.017, 4.01, slate)
      for (let i of [-1, 0, 1]) cube(s * 11.715, 2.762, z + i * 1.16, 0.023, 0.414, 0.91, 0xcceeff, true)
      label('BAY   0' + (j + (s > 0 ? 2 : 5)), 11.73 * s, 4.46, z, 2.12, 0.6, -s * half)
      for (let k of [-1, 1]) {
        cube(s * 11.42, 0.55, z + k * 2.18, 0.19, 1.1, 0.19, orange)
        for (let v of [0.62, 0.84]) cube(s * 11.42, v, z + k * 2.18, 0.205, 0.098, 0.205, steel)
        bound.push([s * 11.42, 0.55, z + k * 2.18, 0.2, 1.1, 0.2, 0, 'Bollard'])
      }
    }
    for (let j = -2; j <= 2; j++) {
      const x = j * 4.6
      bound.push([x, 3.48, 8.84 * s, 0.241, 7, 0.258, 0, 'Wall column'])
      cube(x, 3.48, 8.84 * s, 0.241, 7, 0.258, steel)
      cube(x, 6.87, 0, 0.206, 0.36, 18, steel)
      cube(x, 5.45, 8.941 * s, 4.14, 1.43, 0.031, 0xe5f4ff, true)
      for (let k = -2; k <= 2; k++) cube(x + k * 0.783, 5.45, 8.89 * s, 0.048, 1.46, 0.05, slate)
      cube(x, 6.57, s * 3, 0.193, 0.085, 3.31, 0xffffed, true)
    }
    for (let j = -3; j <= 3; j++) {
      const x = j * 3.02,
        z = 6.762 * s
      prop('Pallet_rack', x, z, s === 1 ? Math.PI : 0)

      for (let k of [-1, 1])
        for (let l = 0; l < 3; l++) {
          if ((j + k * 2 + l * 11) % 5 === 0) continue
          prop(
            (j + 2 * k + l * 3) % 3 ? 'Freight' : 'Liquid',
            x + k * 0.66,
            z,
            s === 1 ? Math.PI : 0,
            0.24 + l * 1.479 - (l === 2 ? 0.007 : 0),
          )
        }
    }
    cube(0, 0.001, 1.34 * s, 22, 0.002, 0.062, orange)
    cube(0, 0.001, 5.34 * s, 22, 0.002, 0.062, white)
    for (let j = -10; j <= 10; j++) cube(j, 0.001, 1.193 * s, 0.531, 0.002, 0.028, white)
    prop('Guardrail', -5, s * 2.71, half)
  }
  cube(0, 7.25, 0, 24.2, 0.18, 18.26, 0x899396)
  for (let i of [-1, 1]) {
    cube(8.13 + i * 1.06, 0.004, 0, 0.072, 0.004, 2.162, 0x05a471)
    cube(8.13, 0.004, 1.056 * i, 2.162, 0.004, 0.072, 0x05a471)
    cube(4.37, 0.004, i * 0.79, 1.695, 0.004, 0.057, orange)
  }
  label('DROP   01', 8.126, 0.005, 0, 1.86, 0.56, -half, '#00765d', '#ffffff', true)
  label('PICKUP', 3.28, 0.005, 0, 1.41, 0.348, -half, '#f5a20c', '#121d2a', true)
  let m = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76 }),
  )
  m.receiveShadow = true
  root.add(m)
  root.add(new T.Mesh(mergeGeometries(warm), new T.MeshBasicMaterial({ vertexColors: true })))
  return { root, bound }
}
