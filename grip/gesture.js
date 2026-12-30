import { blend } from './rig.js'
const sin = Math.sin,
  cos = Math.cos,
  tau = 2 * Math.PI
export const ease = (value) => {
  let t = Math.min(1, Math.max(0, value))
  return t * t * t * (10 - 15 * t + 6 * t * t)
}
export const ramp = (t, a, b) => ease((t - a) / (b - a))
export const arc = (t, a, b, c, d) => ramp(t, a, b) - ramp(t, c, d)
export function curve(t, keys) {
  let j = 1
  while (j < keys.length - 1 && t > keys[j][0]) j++
  const [t0, a] = keys[j - 1],
    [t1, b] = keys[j]
  return a + (b - a) * ramp(t, t0, t1)
}
export const relaxed = [
  [-22, -20, -14],
  [-16, -17, -31],
  [-4, -13, -25],
]
export const out = [
  [-26, -12, -16],
  [-26, -9, -27],
  [-15, -6, -24],
]
export const closing = [
  [-19, -24, -6],
  [-7, -34, -16],
  [13, -19, -18],
]
export const curled = [
  [-14, -26, -14],
  [3, -26, -30],
  [24, -2, -18],
]
export const fine = [
  [-20, -21, -13],
  [-10, -21, -30],
  [5, -9, -22],
]
export const between = (a, b, f) => a.map((v, i) => blend(v, b[i], Array.isArray(f) ? f[i] : f))
const neutral = [0.22, 0.135, 0.195, 0.24, 0.285]
const settled = [null, [13, 24, 31], [16, 32, 41], [19, 39, 49], [22, 45, 58]]
const folded = [null, [72, 159, 209], [74, 159, 207], [75, 164, 210], [76, 164, 211]]
const extend = [null, [1, 3, 5], [0, 4, 6], [2, 5, 8], [4, 8, 11]]
export const flex = (f1, f2, amt) => f1.map((v, k) => (k ? blend(v, f2[k], amt) : null))
export function lineUp(state, p, cfg, padded = false) {
  const gap = (cfg.sex === 'male' ? [5.19, 3.89, 1.51, 2.05] : [2.08, 1.03, -1.4, -0.75])[cfg.glove]
  const close = (gap - (padded ? 5.8 : 0.42)) * 0.97 + (padded ? 0 : cfg.sex === 'male' ? 1.48 : 0.68)
  const tip = [fine[0], [-10 + close * 0.44, -21, -30], [5 + close * 0.56, -9, -22]]
  state.thumb = between(relaxed, tip, p)
  state.bends = flex(settled, [null, [26, 108, 159], [19, 40, 54], [24, 55, 71], [31, 62, 87]], p)
  state.f = blend(neutral, [0.68, 0.445, 0.255, 0.31, 0.4], p)
  state.opposition = 8 * p
}
export function idle(state, a, side) {
  const phase = a + side * 0.38
  state.at[0] += 4.4 * cos(phase) + side * 4
  state.at[1] += 4 * sin(phase) + 1.4 * sin(2 * phase)
  state.at[2] += 3.8 * cos(phase - 0.45) + side * 7
  state.rot = [7 + 1.6 * sin(phase - 0.6), 5 + 2 * cos(phase), -19 - side * 6 + 2.6 * sin(a)]
  state.elbow = [19 + 2 * sin(phase), 12 + 3 * side]
  state.f = neutral.map((v, i) => v + 0.018 * sin(phase - 0.36 * i) + 0.007 * sin(phase * 2 + 0.3 * i))
  state.thumb = between(relaxed, out, 0.08 + 0.062 * sin(phase - 0.71))
}
export function gesture(state, key, t, cfg, side, primary) {
  const a = tau * t,
    sign = side === primary ? 1 : -1,
    center = state.at[0]
  const shift = sign === -1 ? 0.037 : 0
  const pulse = (delay = 0) =>
    arc(t, 0.018 + shift + delay, 0.32 + delay + shift, 0.57 + shift - delay, 0.94 + shift - delay)
  const p = pulse()
  idle(state, a, side)
  const fingers = state.f
  if (key === 'relax') return
  if (key === 'spread') {
    state.bends = settled.map((b, i) => (i ? blend(b, extend[i], pulse(0.014 * i)) : null))
    state.f = blend(fingers, [0.04, 0.012, 0.02, 0.043, 0.055], p)
    state.thumb = between(relaxed, out, [pulse(0.015), pulse(0.037), pulse(0.053)])
    state.spread = 0.59 * pulse(0.058)
    state.wrist = 5 * p
    state.rot[2] += 15 * p
    state.at[0] += 14 * p
    state.at[2] -= 15 * p
  }
  if (key === 'fist') {
    const press = arc(t, 0.34, 0.45, 0.515, 0.65)
    const fold = cfg.glove >= 2 ? 0.953 : 1
    let x = fingers.slice()
    state.bends = settled.map((v, i) => {
      if (!i) return null
      const lag = (4 - i) * 0.017
      const x0 = arc(t, 0.037 + lag + shift, 0.302 + lag + shift, 0.59 - lag + shift, 0.93 - lag + shift)
      x[i] += (0.97 - x[i]) * x0
      let joints = [v[0], v[1] - v[0], v[2] - v[1]],
        dest = folded[i],
        ang = 0
      return joints.map((b, h) => {
        let phase = arc(
          t,
          0.047 + lag + shift + [0.024, 0, 0.018][h],
          0.31 + lag + shift + [0.021, 0, 0.035][h],
          0.608 - lag + shift,
          0.904 - lag + shift + [0, 0.011, 0.023][h],
        )
        const amount = (dest[h] - (dest[h - 1] || 0)) * fold + press * (h === 1 ? 1.6 : 0)
        return (ang += b + (amount - b) * phase)
      })
    })
    state.f = x
    let open = arc(t, 0.002, 0.14, 0.78, 0.99),
      op = arc(t, 0.17 + shift, 0.335 + shift, 0.603 + shift, 0.793 + shift)
    let last = arc(t, 0.294 + shift, 0.435 + shift, 0.512 + shift, 0.68 + shift)
    const end =
      cfg.glove > 1
        ? [
            [-14, -27, -11],
            [2, -28, -28],
            [24, -4, -17],
          ]
        : curled.slice()
    if (cfg.sex === 'female' && cfg.glove < 2) end[0] = [-14, -25, -16]
    state.thumb = between(between(between(relaxed, out, open * 0.44), closing, op), end, last)
    state.opposition = 10 * last
    state.rot[2] -= 22 * p
    state.wrist = -5 * p - 2 * press
    state.at[2] += 16 * p
  }
  if (key === 'pinch') {
    lineUp(state, p, cfg)
    state.rot[2] -= 31 * pulse(0.012)
    state.at[2] -= 27 * p
    state.at[0] += 8 * p
    state.elbow = [14, 14]
    state.rot[0] += 4 * p
  }
  if (key === 'point') {
    const ext = pulse(0.021)
    state.f = blend(fingers, [0.62, 0.03, 0.89, 0.92, 0.95], p)
    state.bends = settled.map((v, i) =>
      i ? blend(v, i === 1 ? [0, 3, 7] : folded[i].map((j) => j * 0.94), pulse(0.012 * (4 - i))) : null,
    )
    state.thumb = between(
      relaxed,
      [
        [-18, -24, -10],
        [-4, -25, -26],
        [17, -7, -24],
      ],
      pulse(0.065),
    )
    state.opposition = 8 * ext
    state.at[2] -= 73 * pulse(0.064)
    state.at[1] += 27 * ext
    state.at[0] -= 13 * p
    state.rot = [6 + 6 * p, 7 + sign * 1.3 * p, -20 - 10 * p]
    state.elbow = [22 + 4 * p, 14]
  }
  if (key === 'wave') {
    if (sign < 0) {
      state.at[0] += 26
      state.at[1] -= 42
      state.rot[2] -= 14
      state.f = fingers.map((x) => x + 0.12)
      return
    }
    const up = arc(t, 0.01, 0.236, 0.752, 0.994)
    const opening = arc(t, 0.066, 0.244, 0.779, 0.974)
    const sweep = (time) => sin((time - 0.239) * tau * 3.26) * arc(time, 0.148, 0.282, 0.702, 0.847)
    const swing = sweep(t),
      lag = sweep(t - 0.021)
    state.thumb = between(relaxed, out, opening * (0.77 + 0.046 * lag))
    state.bends = settled.map((v, i) =>
      i
        ? blend(
            v,
            extend[i].map((x, h) => x + 2 + 1.2 * h + 1.6 * sweep(t - 0.012 * i)),
            arc(t, 0.04 + i * 0.008, 0.203 + i * 0.011, 0.765 + i * 0.008, 0.942 + i * 0.008),
          )
        : null,
    )
    state.f = blend(fingers, [0.075, 0.025, 0.039, 0.058, 0.067], opening)
    state.spread = opening * (0.12 + 0.04 * lag)
    // Sweep the whole raised forearm about the elbow. The wrist follows
    // the arc and the fingertips trail the direction change.
    state.at = blend(state.at, [center + 14 + 83 * swing, 96 - 15 * swing * swing, -34 + 7 * lag], up)
    state.rot = blend(state.rot, [64 - 5 * lag * lag, 1 - 31 * lag, -4 - 27 * lag], up)
    state.elbow = blend(state.elbow, [52 - 5 * swing * swing, 4 - 31 * swing], up)
  }
  if (key === 'walk' || key === 'run') {
    const sprint = key === 'run',
      swing = side * (sin(a) - 0.064 * sin(3 * a)),
      lag = side * cos(a)
    const bob = -cos(2 * a - 0.2),
      flick = sin(2 * a + 0.72)
    const mult = sprint ? 0.9 : 0.44
    state.f = fingers.map((x, i) => x + (0.89 - x) * mult + 0.021 * sin(a * side + i * 0.31))
    state.thumb = between(
      relaxed,
      sprint ? curled : closing,
      sprint ? 0.83 + 0.032 * swing : 0.37 + 0.064 * swing,
    )
    state.at = [
      center + (sprint ? 14 : 42) - (sprint ? 29 : 21) * swing + 6 * lag,
      (sprint ? 11 : -61) + (sprint ? 57 : 32) * swing + (sprint ? 10 : 5) * bob,
      -17 - (sprint ? 111 : 91) * swing - 6 * lag,
    ]
    state.rot = [
      (sprint ? 24 : -13) + (sprint ? 24 : 23) * swing + 4 * lag,
      11 + (sprint ? 8 : 5) * swing + 2 * lag,
      -68 - 8 * swing + (sprint ? 4 : 2) * flick,
    ]
    state.elbow = [(sprint ? 36 : 5) + (sprint ? 22 : 20) * swing + 2 * lag, 12 + 5 * swing]
    state.wrist = 2.7 * lag
    state.twist = -3 * lag
  }
}
