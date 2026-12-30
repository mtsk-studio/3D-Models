import { arc, ramp, ease, curve, between } from './gesture.js'
import pads from './pads.json'
import { blend } from './rig.js'
const tau = Math.PI * 2,
  cos = Math.cos,
  sin = Math.sin
export const pitch = 20.8,
  capY = 10
// Time, letter and finger are kept together so a pressed key follows the pad.
const notes = [
  [0.195, 'J'],
  [0.405, 'A'],
  [0.682, 'K'],
  [0.915, 'D'],
  [1.15, 'L'],
  [1.404, 'F'],
  [1.622, 'S'],
  [1.87, 'SPACE'],
  [2.22, 'F'],
  [2.418, 'L'],
  [2.65, 'A'],
  [2.89, 'S'],
  [3.104, 'K'],
  [3.41, 'SPACE'],
  [3.705, 'J'],
  [3.95, 'D'],
  [4.222, ';'],
  [4.53, 'F'],
]
const strokes = notes.map(([hit, name]) => {
  let side = 'ASDF'.includes(name) ? -1 : 1
  let k = name === 'SPACE' ? 0 : 1 + (side < 0 ? 'FDSA' : 'JKL;').indexOf(name)
  return { hit, name, k, side }
})
export const typingDuration = 4.86
export const playingKeys = new Set(strokes.map((s) => s.name))
export const keyId = (name) => 'Key_' + (name === ';' ? 'Semi' : name)
const press = (time, hit) => arc(time, hit - 0.04, hit, hit + 0.018, hit + 0.073)
const attack = (time, hit) =>
  0.79 * arc(time, hit - 0.114, hit - 0.04, hit + 0.073, hit + 0.151) + 0.21 * press(time, hit)
export function typing(state, prop, t, side, cfg) {
  const time = t * typingDuration,
    sc = cfg.sex === 'female' ? 0.914 : 1
  const coords = pads[cfg.sex + cfg.glove]
  prop.at = [0, -62, -135]
  prop.size = sc
  let at = [63 * sc, capY * sc + coords[1][1] * -1 + 9.7, 154 * sc]
  let weights = [0, 0, 0, 0, 0],
    strong = 0,
    hitPos = at
  let anticipate = [0, 0, 0, 0, 0],
    wave = 0
  for (let { hit, k, side: hand } of strokes)
    if (hand === side) {
      const amp = attack(time, hit)
      weights[k] = Math.max(amp, weights[k])
      anticipate[k] = Math.max(
        anticipate[k],
        arc(time, hit - 0.183, hit - 0.119, hit - 0.11, hit - 0.047),
      )
      const w = arc(time, hit - 0.167, hit - 0.046, hit + 0.072, hit + 0.157)
      if (w > 0) {
        let [x, y, z] = coords[k]
        const destX = (k ? (k + 0.5) * pitch : 22) * sc
        const target = [destX - x, capY * sc - y - 3.15 * sc * press(time, hit), (k ? 0 : 41.6 * sc) - z]
        hitPos = blend(hitPos, target, w / (strong + w))
        strong += w
      }
      wave += arc(time, hit - 0.176, hit - 0.02, hit + 0.01, hit + 0.166)
    }
  at[0] += 1.8 * sin(tau * t * 2 + 0.5 * side)
  at[2] += 3.7 * sin(tau * t * 3 + side)
  at[1] += 1.3 * cos(tau * t * 4)
  // Wrist travel anticipates the key. Leave room for the other fingers to hover.
  const y = Math.max(...weights)
  at = blend(at, hitPos, Math.min(1, strong))
  if (strong > 0.01) at[1] += Math.max(0, 1 - y) * 1.6 * strong
  state.at = [at[0], at[1] + prop.at[1], at[2] + prop.at[2]]
  state.rot = [0, 0, 0]
  state.elbow = [9 + wave * 0.9, 9 + wave * 1.7]
  const ty = [[0], [10, 46, 75], [10, 49, 80], [12, 52, 81], [17, 55, 81]]
  const hover = [null, [-1, 36, 67], [0, 41, 71], [0, 40, 72], [5, 40, 71]]
  state.f = [0.2, 0.28, 0.26, 0.32, 0.38]
  state.yaws = [0, 5, -3, -4, -3]
  const thumbOpen = [
    [-12, -13, -26],
    [-8, -12, -35],
    [2, -9, -26],
  ]
  state.thumb = between(
    thumbOpen,
    [
      [-9, -18, -25],
      [-6, -18, -32],
      [1, -13, -25],
    ],
    weights[0],
  )
  state.bends = ty.map((angles, k) => {
    if (!k) return null
    const coupled = ((weights[k - 1] || 0) + (weights[k + 1] || 0)) * (k === 3 ? 0.14 : 0.074)
    const lift = anticipate[k] * 4 + 2.3 * sin(tau * t * 3 + k + side) + 2.2 * weights[4]
    return blend(
      hover[k].map((q, i) => q - lift + coupled * (i === 0 ? 8 : 5)),
      angles,
      weights[k],
    )
  })
}
export function contactHeight(t, x, z, side) {
  for (let { name, hit, k, side: hand } of strokes) {
    let travel = press(t * typingDuration, hit)
    if (
      travel &&
      hand === side &&
      (k === 0
        ? Math.abs(z - 41.6) < 11 && Math.abs(x + 20) < 73
        : Math.abs(x - hand * (k + 0.5) * pitch) < 10.4 && Math.abs(z) < 10.4)
    )
      return capY - 3.15 * travel
  }
  return capY
}
export function keysAt(group, t, which = 0) {
  let time = t * typingDuration
  for (let name of playingKeys) group.getObjectByName(keyId(name)).position.y = 0
  for (let { name, hit, side } of strokes) {
    if (which && which !== side) continue
    let travel = press(time, hit)
    if (travel) group.getObjectByName(keyId(name)).position.y = -3.15 * travel
  }
}
// A pull advances the viewer one rung. Each hand changes its support every
// other rung. The shared distance keeps the planted wrist locked in place.
export const rung = 218
export const pull = (t) => rung * (2 * t - (0.68 * sin(tau * 2 * t)) / (2 * tau * 0.5))
export const homeY = -149
export function climb(state, prop, t, side, grip) {
  let phase = (t + (side < 0 ? 0.5 : 0)) % 1
  let transfer = ramp(phase, 0.104, 0.366)
  let open = arc(phase, 0.004, 0.126, 0.358, 0.484)
  let retract = arc(phase, 0.059, 0.175, 0.29, 0.413)
  let reach = arc(phase, 0.009, 0.159, 0.31, 0.477)
  let y = homeY + 2 * rung * transfer - pull(phase)
  let x = 100 + reach * 9 + 8 * sin(tau * (phase - 0.1)) * reach
  prop.at = [0, 0, -157]
  prop.size = 1
  grip([x, y, -157], [0, 0, 0], 17, 1 - open)
  state.at[1] += 56 * open + 4 * reach
  state.at[2] += 144 * retract + 7 * reach
  state.thumb = between(
    state.thumb,
    [
      [-19, -19, -12],
      [-16, -20, -24],
      [-3, -12, -23],
    ],
    retract * 0.87,
  )
  state.f = blend(state.f, [0.31, 0.26, 0.33, 0.35, 0.4], retract)
  state.bends = state.bends.map((b, i) =>
    i ? blend(b, [12 + i * 2, 36 + i * 2, 51 + i * 2], retract * 0.85) : null,
  )
  state.rot[0] += open * (6 + 7 * transfer)
  state.rot[1] += open * 3
  state.rot[2] -= reach * 6
  state.elbow = [25 + Math.min(18, y * 0.09) + 4 * reach, 10 + 4 * reach]
}
export function rungsAt(group, t) {
  for (let i = -3; i <= 6; i++) {
    const b = group.getObjectByName('Rung_' + (i + 3))
    let y = homeY + rung * i - pull(t)
    if (y < -rung * 5) y += rung * 10
    let q = 1 - ramp(Math.abs(y), 704, 746)
    b.position.y = Math.max(-746, Math.min(746, y))
    b.scale.set(1, Math.max(0.00001, q), Math.max(0.00001, q))
  }
}
