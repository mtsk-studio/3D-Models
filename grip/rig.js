import * as T from 'three'
import { bases, skinGeometry } from './surface.js'
import { dress } from './gear.js'
const P = Math.PI,
  d = P / 180,
  s = Math.sin,
  c = Math.cos,
  V = (...a) => new T.Vector3(...a),
  Q = () => new T.Quaternion()
export const digits = ['Thumb', 'Index', 'Middle', 'Ring', 'Little']
const axis = V(1, 0, 0)
export const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
export const rest = [0.18, 0.11, 0.18, 0.23, 0.28],
  open = [0.03, 0.025, 0.03, 0.05, 0.065],
  power = [0.78, 0.76, 0.8, 0.84, 0.87],
  pinch = [1.18, 0.445, 0.216, 0.19, 0.19],
  point = [0.73, 0.025, 0.8, 0.82, 0.88],
  fist = [0.98, 0.981, 0.994, 0.99, 0.995]
function quat(a, pitch, spread) {
  let rem = Q().setFromUnitVectors(a, V(0, 0, -1))
  return Q()
    .setFromEuler(new T.Euler(-d * pitch, -d * spread, 0, 'YXZ'))
    .multiply(rem)
}
export function makeArm(config, side) {
  let { sex, glove, tone, lod } = config,
    base = bases[sex],
    R = side === 1,
    suffix = R ? 'R' : 'L'
  let bones = [],
    org = base.base.map((p) => V(...p).multiplyScalar(0.001)),
    end = base.end.map((p) => V(...p).multiplyScalar(0.001))
  const { geo, material } = skinGeometry(sex, lod, side, glove, tone)
  let actor = new T.Group()
  actor.name = 'Arm_' + suffix
  let body = new T.SkinnedMesh(geo, material)
  body.name = 'GRIP_' + (R ? 'Right' : 'Left')
  body.frustumCulled = false
  actor.add(body)
  for (let i = 0; i < 18; i++) {
    let k = i - 3,
      up = i === 0 ? -1 : i < 3 ? i - 1 : k % 3 === 0 ? 2 : i - 1,
      b = new T.Bone()
    b.name =
      (i === 0
        ? 'Forearm'
        : i === 1
          ? 'ForearmTwist'
          : i === 2
            ? 'Hand'
            : digits[Math.floor(k / 3)] + '_0' + (1 + (k % 3))) +
      '_' +
      suffix
    b.position.copy(org[i])
    if (up >= 0) b.position.sub(org[up])
    b.position.x *= side
    ;(up === -1 ? body : bones[up]).add(b)
    bones.push(b)
  }
  let tips = []
  for (let i = 0; i < 5; i++) {
    let ix = i * 3 + 5,
      b = new T.Bone()
    b.name = digits[i] + '_End_' + suffix
    b.position.subVectors(end[ix], org[ix])
    b.position.x *= side
    bones[ix].add(b)
    bones.push(b)
    tips.push(b)
  }
  let skel = new T.Skeleton(bones)
  body.bind(skel)
  let palm = new T.Group()
  palm.name = 'GripSocket_' + suffix
  palm.position.set(-0.006 * side, -0.051, -0.088)
  bones[2].add(palm)
  let tool = new T.Group()
  tool.name = 'PinchSocket_' + suffix
  tips[1].add(tool)
  let cuff = new T.Group()
  cuff.name = 'CuffSocket_' + suffix
  bones[1].add(cuff)
  cuff.position.z = -0.07
  actor.userData = {
    units: 'metres',
    side: suffix,
    hand: sex,
    glove: ['Bare', 'Medical', 'Work', 'Tactical'][glove],
    grip: palm.name,
  }
  let scale = sex === 'female' ? 0.883 : 1
  const gear = dress(config, side, bones, base)
  let dirs = org.map((p, k) => end[k].clone().sub(p).normalize())
  function mirror(q) {
    if (!R) {
      q.y = -q.y
      q.z = -q.z
    }
    return q
  }
  function pose(state) {
    let { at, rot, f, spread = 0, wrist = 0, twist = 0, joints = null } = state
    let armQ = Q().setFromEuler(new T.Euler(rot[0] * d, rot[1] * d, rot[2] * d, 'YXZ'))
    let localHand = Q()
    if (state.elbow) {
      const q0 = armQ.clone()
      armQ.setFromEuler(new T.Euler(state.elbow[0] * d, state.elbow[1] * d, rot[2] * d, 'YXZ'))
      localHand.copy(armQ).invert().multiply(q0)
    }
    let shift = org[0].clone().applyQuaternion(armQ)
    bones[0].position.set(at[0] * 0.001, at[1] * 0.001, at[2] * 0.001).add(shift)
    bones[0].position.x *= side
    bones[0].quaternion.copy(mirror(armQ))
    bones[1].rotation.z = twist * side * d * 0.68
    bones[2].rotation.set(wrist * d, 0, twist * side * d * 0.32)
    if (state.elbow) bones[2].quaternion.premultiply(mirror(localHand))
    for (let k = 0; k < 5; k++) {
      let start = 3 + 3 * k,
        qprev = Q(),
        curl = f[k]
      for (let h = 0; h < 3; h++) {
        let i = start + h,
          axis0 = dirs[i],
          delta
        if (joints) curl = joints[k][h]
        if (k === 0) {
          // The saddle joint carries the thumb across the palm. Bend both distal
          // joints in the transported frame, avoiding a change of basis near pinch.
          if (state.thumb) {
            const dir = V(...state.thumb[h]).normalize()
            delta = Q().setFromUnitVectors(axis0, dir)
            const spin = (state.opposition ?? 0) * [0.54, 0.88, 1][h]
            if (spin) delta.premultiply(Q().setFromAxisAngle(dir, spin * d))
          } else {
            let a = T.MathUtils.clamp(curl, 0, 1)
            const from = [
              [-23, -16, -21],
              [-19, -13, -30],
              [-9, -9, -26],
            ][h]
            const to = [
              [-14, -27, -9],
              [3, -27, -28],
              [23, -6, -17],
            ][h]
            const dir = V(...blend(from, to, a)).normalize()
            delta = Q().setFromUnitVectors(axis0, dir)
            if (joints && h > 0) {
              let prev = V(...dirs[i - 1]).applyQuaternion(qprev)
              const dx = V(
                ...(h === 1
                  ? blend([-23, -16, -21], [-14, -27, -9], a)
                  : blend([-19, -13, -30], [3, -27, -28], a)),
              ).normalize()
              delta.premultiply(Q().setFromUnitVectors(dx, prev))
            }
          }
        } else {
          let spread0 = [0, -12, -0.8, 9, 20][k]
          let a = joints ? joints[k][0] : curl,
            b = joints ? joints[k][1] : curl,
            e = joints ? joints[k][2] : curl
          let angle = [a * 75 + 3, a * 75 + b * 90 + 3, a * 75 + b * 90 + e * 53 + 3][h]
          let yaw = state.yaws?.[k] ?? spread0 * (1.02 - a * 1.02 + spread * 0.87)
          if (state.bends?.[k]) angle = state.bends[k][h]
          delta = quat(axis0, angle, yaw)
          if (state.fan?.[k]) delta.premultiply(Q().setFromAxisAngle(V(0, 0, 1), -d * state.fan[k]))
        }
        let local = qprev.clone().invert().multiply(delta)
        bones[i].quaternion.copy(mirror(local))
        qprev.copy(delta)
      }
    }
    body.updateMatrixWorld(true)
  }
  return { actor, body, bones, org, end, pose, tips, side, scale, palm, skel, gear }
}
export function disposeArm(arm) {
  let mats = new Set()
  arm.actor.traverse((o) => {
    if (o.isMesh || o.isLine) {
      o.geometry.dispose()
      mats.add(o.material)
    }
  })
  for (let m of mats) {
    if (m.userData?.ownTexture) m.map?.dispose()
    m.dispose()
  }
  arm.skel.dispose()
  arm.actor.removeFromParent()
}
