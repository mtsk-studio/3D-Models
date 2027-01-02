import * as T from 'three'
import { lightning } from './lightning.js'

// A STEP track swaps visible meshes for ordinary glTF players which cannot
// execute the live GPU effects. Sampling the same paths keeps the anchors fixed.
export function portableNova(root, blade) {
  const gold = blade.clone()
  gold.name = 'Auric_blade'
  gold.children.forEach((o) => {
    o.name = 'Gold_' + o.name
    const polished = o.material.name === 'Honed edge'
    const face = o.material.name === 'Meteorite'
    o.material = o.material.clone()
    o.material.name = 'Gold ' + o.material.name
    o.material.color.setHex(polished ? 0xffdf93 : face ? 0xffbf40 : 0xd1892a)
    o.material.metalness = 0.97
    o.material.roughness = polished ? 0.19 : 0.31
    o.material.normalScale.multiplyScalar(0.61)
    o.material.emissive.setHex(0)
  })
  root.add(gold)
  const neon = new T.MeshStandardMaterial({
    name: 'Electric gold',
    color: 0xffc418,
    emissive: 0xffbe17,
    emissiveIntensity: 3,
    side: T.DoubleSide,
  })
  const arcs = lightning()
  const layers = []
  for (const age of [0.8, 1.08, 1.46, 1.82, 2.13, 2.7, 3.49, 4.89, 5.6, 6.44]) {
    arcs.update(true, age, 1, 1280, 720)
    const g = arcs.mesh.geometry,
      { origin, endPoint, energy } = g.attributes
    const points = [],
      indices = [],
      x = new T.Vector3(),
      y = new T.Vector3(),
      dir = new T.Vector3(),
      normal = new T.Vector3(),
      v = new T.Vector3()
    for (let j = 0; j < g.instanceCount; j++) {
      if (energy.getY(j) < 0.12 || energy.getZ(j) !== 0) continue
      x.fromBufferAttribute(origin, j)
      y.fromBufferAttribute(endPoint, j)
      dir.subVectors(y, x).normalize()
      normal.set(0, 0, 1).cross(dir).normalize()
      if (!normal.lengthSq()) continue
      const r = energy.getX(j) * 0.78
      for (let cross = 0; cross < 2; cross++) {
        const start = points.length / 3
        for (let p of [x, y])
          for (let side of [1, -1]) {
            v.copy(p)
              .addScaledVector(normal, r * side)
              .addScaledVector(dir, p === x ? -r * 0.45 : r * 0.45)
            points.push(v.x, v.y, v.z)
          }
        indices.push(start, start + 2, start + 1, start + 1, start + 2, start + 3)
        normal.cross(dir)
      }
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    const layer = new T.Mesh(geo, neon)
    layer.name = 'Arc_' + layers.length
    root.add(layer)
    layers.push(layer)
  }
  arcs.mesh.geometry.dispose()
  arcs.mesh.material.dispose()
  gold.scale.setScalar(0)
  for (const o of layers) o.scale.setScalar(0)
  return (tracks, nova, duration) => {
    function visibility(o, on, changes) {
      const times = [0],
        values = [on, on, on]
      if (nova)
        for (let time of changes) {
          on = 1 - on
          times.push(time)
          values.push(on, on, on)
        }
      times.push(duration)
      values.push(on, on, on)
      tracks.push(new T.VectorKeyframeTrack(o.name + '.scale', times, values, T.InterpolateDiscrete))
    }
    visibility(blade, 1, [1.4])
    visibility(gold, 0, [1.4])
    const cues = [
      [0.55, 0.94],
      [0.94, 1.24],
      [1.24, 1.43, 1.61, 1.76],
      [1.43, 1.61, 1.76, 2],
      [2, 2.32],
      [2.65, 2.9],
      [3.44, 3.65],
      [4.84, 5.09],
      [5.55, 5.79],
      [6.4, 6.62],
    ]
    layers.forEach((o, i) => visibility(o, 0, cues[i]))
  }
}
