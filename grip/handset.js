import * as T from 'three'
import { arc, ramp } from './gesture.js'
const rad = Math.PI / 180,
  sin = Math.sin,
  cos = Math.cos
export const clock = 4.6
export function stroke(t) {
  // Touch, pull upward, lift, move back slightly, pull downward and release.
  const up = ramp(t, 0.215, 0.353),
    down = ramp(t, 0.638, 0.792)
  const tap = arc(t, 0.127, 0.205, 0.356, 0.441) + arc(t, 0.546, 0.627, 0.797, 0.875)
  const returnArc = arc(t, 0.378, 0.491, 0.502, 0.609)
  return {
    u: up - down,
    off: 1 - tap,
    returnArc,
    scroll: 0.83 * (up - down) + 0.17 * arc(t, 0.263, 0.416, 0.68, 0.864),
  }
}
export function handset(state, prop, t, cfg, scale) {
  const a = t * 2 * Math.PI,
    { u, off, returnArc, scroll } = stroke(t)
  const lf = cfg.sex === 'female',
    g = cfg.glove
  const rise = arc(t, 0.008, 0.192, 0.853, 0.993)
  const x = cfg.side === 'both' ? 27 : -23
  prop.at = [
    x + 14 * (1 - rise) + 2.4 * sin(a),
    -16 + 45 * rise + 2.2 * sin(2 * a) - 1.3 * scroll,
    -132 + 25 * rise + 2.8 * cos(a),
  ]
  prop.rot = [
    -18 - 10 * rise + 1.45 * sin(a) - 1.2 * scroll,
    -6 + 2 * cos(a) - 2 * off,
    -5 + 2.5 * rise + 1.1 * sin(2 * a) - 0.71 * u,
  ]
  const [rx, ry, rz] = prop.rot
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx * rad, ry * rad, rz * rad, 'YXZ'))
  const wrist = [63.9 + [0, 0.57, 2.22, 1.78][g], -(lf ? 53.8 : 50.4) - [0, 0.7, 2, 1.6][g], 80.4]
  state.at = new T.Vector3(...wrist)
    .multiplyScalar(scale)
    .applyQuaternion(q)
    .add(new T.Vector3(...prop.at))
    .toArray()
  state.rot = [rx, ry, rz - 90]
  state.elbow = [4 + 3 * sin(a), 19 + 2 * cos(a)]
  state.f = [0.48, 0.52, 0.54, 0.56, 0.57]
  const pad = [1, 0.64, 0, 0.15][g]
  const middle = lf ? 86 - [0, 0, 0.73, 0.45][g] : 84.8
  state.bends = [
    null,
    [86.85, 98 + pad * 2, 106.3 + pad * 4 + (lf ? 0.6 : 0)],
    [middle, 102 + pad, 113 + pad * 3 + (lf ? 1.2 : 0)],
    [lf ? 85.1 : 83, 97 + pad, 107 + pad * 4 + (lf ? 6.5 : 0)],
    [89, 104, 120],
  ]
  state.fan = [0, 12, 4, 1, 0]
  state.yaws = [0, -11, -3, 6, 10]
  const directions = [52 + 11 * u, 1 + 22 * u, -49 + 31 * u]
  const depth = [2.5, 17, 12.5]
  state.thumb = directions.map((ang, k) => {
    const z =
      depth[k] -
      off * [1.3, 2.7, 4.6][k] -
      (k === 1 ? u * (lf ? 0.23 : 0.39) + [0, 0.73, 2.02, 1.61][g] + (lf ? 0.07 : 0) : 0)
    const length = [31.7, 37.55, 28.5][k]
    const v = Math.sqrt(length * length - z * z),
      angle = (ang + returnArc * 5) * rad
    return [-v * sin(angle), -v * cos(angle), -z]
  })
}
