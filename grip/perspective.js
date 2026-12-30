import * as T from 'three'
import { tones } from './surface.js'
// The library ends at the elbow. Only the first-person monitor needs the
// continuations below. They terminate past the shoulder, outside the shot.
const V = (...a) => new T.Vector3(...a)
export function continuation(arm, cfg) {
  const bare = !cfg.sleeve,
    side = arm.side,
    sc = arm.scale
  const rows = 26,
    n = 36,
    positions = new T.BufferAttribute(new Float32Array((rows + 1) * (n + 1) * 3), 3)
  const geo = new T.BufferGeometry(),
    ix = [],
    uv = []
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= n; i++) {
      let k = j * (n + 1) + i
      uv.push(i / n, j / rows)
      if (i < n && j < rows) ix.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1)
    }
  geo.setAttribute('position', positions)
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(ix)
  let mat
  if (bare)
    mat = new T.MeshStandardMaterial({
      color: new T.Color(tones[cfg.tone]).multiply(new T.Color(0xcf9673)),
      roughness: 0.6,
    })
  else
    arm.actor.traverse((o) => {
      if (o.isMesh && o.material.name === 'Sleeve') mat = o.material
    })
  mat ??= new T.MeshStandardMaterial({ color: 0x222b35, roughness: 0.68 })
  const mesh = new T.Mesh(geo, mat)
  mesh.name = 'ViewExtension'
  mesh.frustumCulled = false
  mesh.visible = false
  arm.actor.add(mesh)
  const elbow = arm.bones[0],
    here = V(),
    direction = V(),
    x = V(),
    y = V(),
    z = V(),
    rot = new T.Quaternion(),
    pt = V()
  function update(active) {
    mesh.visible = active
    if (!active) return
    elbow.getWorldQuaternion(rot)
    here
      .set((bare ? (cfg.sex === 'male' ? -0.007 : 0.001) : -0.007) * side, -0.001, 0)
      .applyQuaternion(rot)
      .add(elbow.getWorldPosition(pt))
    direction.set(0, 0, 1).applyQuaternion(rot)
    const reach = V(side * 0.28, -0.264, 0.458).sub(here)
    const start = here.clone().addScaledVector(direction, bare ? -0.028 : -0.016)
    const turn = here.clone().addScaledVector(direction, 0.064)
    const end = here.clone().add(reach)
    const path = new T.CubicBezierCurve3(start, turn, here.clone().lerp(end, 0.48), end)
    x.set(1, 0, 0).applyQuaternion(rot)
    for (let j = 0; j <= rows; j++) {
      const t = j / rows
      path.getPoint(t, pt)
      path.getTangent(t, z)
      y.crossVectors(z, x).normalize()
      x.crossVectors(y, z).normalize()
      const r = (bare ? 0.038 : 0.05) * sc * (0.76 + 0.29 * Math.min(1, j / 4) + 0.25 * t)
      for (let i = 0; i <= n; i++) {
        const a = (2 * Math.PI * i) / n,
          s = Math.sin(a),
          c = Math.cos(a)
        let rad = r + (bare ? 0.0005 : 0.0017) * Math.sin(28 * t + 3 * a) * Math.sin(8 * a - 12 * t)
        positions.setXYZ(
          j * (n + 1) + i,
          pt.x + rad * (c * x.x + s * y.x),
          pt.y + rad * (c * x.y + s * y.y),
          pt.z + rad * (c * x.z + s * y.z),
        )
      }
    }
    positions.needsUpdate = true
    geo.computeVertexNormals()
  }
  return update
}
