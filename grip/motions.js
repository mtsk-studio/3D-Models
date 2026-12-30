import * as T from 'three'
import { gesture, arc, ramp, ease, curve, lineUp, between, relaxed, closing, idle } from './gesture.js'
import { typing, typingDuration, keysAt, climb, rungsAt } from './interaction.js'
import { handset, clock, stroke } from './handset.js'
import contacts from './contacts.json'
import { open, rest, fist, power, pinch, point, blend } from './rig.js'
const P = Math.PI,
  A = P * 2,
  s = Math.sin,
  c = Math.cos,
  d = P / 180,
  clamp = T.MathUtils.clamp,
  lerp = T.MathUtils.lerp
export const actions = [
  ['relax', 'Relaxed idle', 3.6, 'Basics'],
  ['spread', 'Spread fingers', 2.8, 'Basics'],
  ['fist', 'Make a fist', 2.4, 'Basics'],
  ['pinch', 'Precision pinch', 2.55, 'Basics'],
  ['point', 'Point', 2.6, 'Basics'],
  ['wave', 'Wave', 2.95, 'Basics'],
  ['walk', 'Walk cycle', 1.18, 'Locomotion'],
  ['run', 'Sprint cycle', 0.77, 'Locomotion'],
  ['pickup', 'Pick up & place', 4, 'Objects', 'Can'],
  ['lever', 'Open a door', 3.5, 'Objects', 'Lever'],
  ['torch', 'Hold flashlight', 3.35, 'Objects', 'Torch'],
  ['button', 'Press a button', 2.4, 'Objects', 'Button'],
  ['drink', 'Drink from a can', 4.5, 'Objects', 'Can'],
  ['key', 'Turn a key', 3.2, 'Objects', 'Key'],
  ['climb', 'Climb a ladder', 2.7, 'Two hands', 'Ladder'],
  ['phone', 'Use a phone', clock, 'Objects', 'Phone'],
  ['carry', 'Carry a box', 4.1, 'Two hands', 'Crate'],
  ['drive', 'Steer a vehicle', 4.6, 'Two hands', 'Wheel'],
  ['type', 'Type on keyboard', typingDuration, 'Two hands', 'Keys'],
  ['hammer', 'Use a hammer', 3.2, 'Objects', 'Hammer'],
].map(([key, label, seconds, group, prop]) => ({ key, label, seconds, group, prop }))
export function smooth(x) {
  x = clamp(x, 0, 1)
  return x * x * (3 - 2 * x)
}
const step = (x, a, b) => smooth((x - a) / (b - a)),
  span = (x, a, b, u = 1 - b, v = 1 - a) => step(x, a, b) - step(x, u, v)
const V = (...a) => new T.Vector3(...a)
function cylinderGrip(fit, amt, large = false) {
  const [angles, ...fingers] = fit
  let thumb = [angles.slice(0, 3), angles.slice(3, 6), angles.slice(6)]
  let bends = [null, ...fingers]
  const f = blend(open, [0.47, 0.57, 0.61, 0.62, 0.64], amt)
  for (let i = 1; i <= 4; i++) bends[i] = blend([6, 9, 11], bends[i], amt)
  // Follow the arc between the open and wrapped pose at a uniform
  // angular rate. Opposing target vectors must not shrink at mid-grasp.
  const relax = 4 * amt * (1 - amt)
  thumb = thumb.map((target, i) => {
    const from = V(
      ...[
        [-26, -19, 4],
        [-27, -15, 0],
        [-19, -8, -4],
      ][i],
    ).normalize()
    const goal = V(...target)
    const length = goal.length()
    const q = new T.Quaternion().setFromUnitVectors(from, goal.normalize())
    const dir = from.applyQuaternion(new T.Quaternion().slerp(q, amt)).multiplyScalar(length)
    dir.z += relax * (large ? [1, 1.5, 2] : [2.5, 4, 5])[i]
    return dir.toArray()
  })
  for (let k = 1; k < 5; k++) {
    const lag = relax * (k - 2.5) * 1.5
    bends[k] = bends[k].map((a, i) => a + lag * (i + 1))
  }
  return { thumb, bends, f }
}
function attached(center, rot, local) {
  let q = new T.Quaternion().setFromEuler(new T.Euler(...rot.map((a) => a * d), 'YXZ'))
  return V(...center)
    .sub(V(...local).applyQuaternion(q))
    .toArray()
}
export function sample(action, t, cfg, side) {
  const key = action.key,
    primary = cfg.side === 'left' ? -1 : cfg.side === 'right' ? 1 : cfg.lead,
    dominant = side === primary
  const scale = cfg.sex === 'male' ? 1 : 0.883
  let a = t * A,
    p = span(t, 0.04, 0.32),
    breath = s(a),
    one = dominant || cfg.side !== 'both'
  let center = cfg.side === 'both' ? 109 : 0
  let state = {
    at: [center, 2 * breath, 2.3 * s(a + 0.8)],
    rot: [3 + 1.6 * s(a), 3, 4],
    f: rest.slice(),
    spread: 0,
    wrist: 0,
    twist: 0,
  }
  let prop = {
    at: [0, 0, 0],
    rot: [0, 0, 0],
    size: scale,
    phase: t,
    which: cfg.side === 'both' ? 0 : side,
  }
  const placement = (at, rot = [0, 0, 0]) => {
    prop.at = at
    prop.rot = rot
  }
  function grip(at, rot, r = 27, amt = 1, bias = 0) {
    const profile = r >= 26 ? 0 : key === 'drive' ? 2 : key === 'climb' ? 3 : 1
    Object.assign(state, cylinderGrip(contacts[cfg.sex + cfg.glove][profile], amt, r >= 26))
    const easeOff =
      (cfg.glove === 0 ? 1 : cfg.glove === 1 ? 0.91 : 0.7) * (cfg.sex === 'male' ? 1 : 0.84)
    const clearance = profile === 2 ? 2.81 : profile === 3 ? 1.96 : 2.18
    state.thumb[0][2] += amt * (r >= 26 ? easeOff * (cfg.glove === 1 ? 1.18 : 1.7) : clearance)
    state.thumb[1][2] += amt * (r >= 26 ? easeOff * (cfg.glove === 1 ? 0.92 : 1.36) : 0.86)
    let extra = [0, 0.5, 2, 1.65][cfg.glove] + (action.group === 'Two hands' ? (1 - scale) * 16 : 0)
    state.rot = rot
    state.at = attached(at, rot, [
      bias,
      (r >= 26 ? -61 : -47) * scale - extra,
      (r >= 26 ? -79 : -81) * scale,
    ])
  }
  if (!action.prop) {
    gesture(state, key, t, cfg, side, primary)
    return { state, prop }
  }
  if (!one && action.group !== 'Two hands') {
    idle(state, a, side)
    state.at = [167 + 7 * c(a), -60 + breath * 6, 37 + 6 * s(a)]
    state.rot = [-9 + 3 * breath, 11, -42 + 4 * c(a)]
    state.elbow = [15, 17]
    state.f = state.f.map((v, i) => v + 0.127 + 0.023 * s(a + 0.41 * i))
    if (key === 'phone') {
      state.at = [187 + 4 * s(a), -107 + 4 * c(a), 79 + 7 * s(a)]
      state.rot = [-18, 8, -28]
      state.elbow = [12, 10]
    }
    return { state, prop }
  }
  switch (key) {
    case 'pickup':
    case 'drink': {
      const drink = key === 'drink'
      const reach = arc(t, 0.015, 0.198, 0.795, 0.984),
        close = arc(t, 0.167, 0.267, 0.754, 0.841)
      const lift = arc(t, 0.27, 0.454, 0.618, 0.749),
        pull = arc(t, 0.285, 0.483, 0.579, 0.734)
      const sip = drink ? arc(t, 0.394, 0.505, 0.557, 0.66) : 0
      const settle = arc(t, 0.355, 0.431, 0.505, 0.616),
        yaw = pull * (drink ? 4 : 17) - 3 * settle
      const pos = [
        (cfg.side === 'both' ? 82 : -31) - (drink ? 56 : 29) * pull,
        -94 + lift * (drink ? 164 : 126) + settle * 5,
        -159 + pull * (drink ? 145 : 83),
      ]
      const rot = [59 * sip - 3 * settle, yaw, -3 * lift + 2 * pull]
      placement(pos, rot)
      grip(pos, [rot[0], rot[1], rot[2] - 90], 31, close)
      const extend = 1 - reach
      state.at[0] += extend * 101
      state.at[1] += 52 * extend + 21 * reach * extend * 4
      state.at[2] += 93 * extend
      state.rot[2] += 21 * extend
      state.rot[1] += 7 * extend
      state.elbow = [22 + 23 * sip, 17 + 2 * pull]
      break
    }
    case 'torch': {
      const scan = curve(t, [
        [0, 0],
        [0.24, 23],
        [0.34, 20],
        [0.66, -22],
        [0.79, -18],
        [1, 0],
      ])
      const reach = arc(t, 0.003, 0.223, 0.8, 0.995)
      const rot = [-64 - 12 * reach + 4 * s(2 * a), scan, -86 - 3 * s(a)]
      const pos = [
        (cfg.side === 'both' ? 93 : 0) - scan * 0.83,
        -3 + 22 * reach + 6 * s(a),
        -121 - 39 * reach + 8 * c(a),
      ]
      placement(pos, rot)
      grip(pos, rot, 17)
      state.elbow = [-25 + 6 * s(a), 11 + scan * 0.46]
      break
    }
    case 'hammer': {
      const blow = curve(t, [
        [0, 0],
        [0.184, 1],
        [0.255, 0.78],
        [0.335, -1],
        [0.39, -0.55],
        [0.455, -0.66],
        [0.623, 0.87],
        [0.692, 0.7],
        [0.781, -1],
        [0.835, -0.62],
        [0.892, -0.71],
        [1, 0],
      ])
      const strike = arc(t, 0.233, 0.335, 0.337, 0.416) + arc(t, 0.688, 0.781, 0.785, 0.869)
      const rot = [-10 + blow * 38 - 5 * strike, 6 + 2 * s(a), -82 + 4 * blow]
      const pos = [cfg.side === 'both' ? 102 : 0, -8 + blow * 63, -124 + blow * 27 - strike * 15]
      placement(pos, rot)
      grip(pos, rot, 17)
      state.elbow = [14 + 24 * blow, 12 + 2 * c(a)]
      break
    }
    case 'lever': {
      const reach = arc(t, 0.008, 0.201, 0.802, 0.985)
      const turn = arc(t, 0.259, 0.409, 0.611, 0.74),
        hold = arc(t, 0.097, 0.227, 0.759, 0.899)
      const push = arc(t, 0.388, 0.539, 0.558, 0.68)
      const angle = -32 * turn + 1.6 * arc(t, 0.707, 0.744, 0.747, 0.786)
      const rot = [0, 0, angle],
        pos = [cfg.side === 'both' ? 49 : -61, -5, -131 - 74 * push]
      placement(pos, rot)
      const bar = V(75, 0, 0)
        .applyAxisAngle(V(0, 0, 1), d * angle)
        .add(V(...pos))
      grip(bar.toArray(), rot, 16, hold)
      state.at[1] += 78 * (1 - hold)
      state.at[2] += 63 * step(1 - hold, 0.39, 1)
      state.at[0] += 15 * (1 - reach)
      state.elbow = [15 - 6 * turn, 13 + 3 * turn]
      break
    }
    case 'button': {
      const press = arc(t, 0.035, 0.395, 0.667, 0.955),
        sink = arc(t, 0.394, 0.455, 0.58, 0.66)
      const pointNow = arc(t, 0.008, 0.315, 0.695, 0.984)
      const pos = [center - 42 * scale, -13, -200 - 6 * sink]
      placement(pos)
      prop.down = sink
      state.f = blend(rest, [0.51, 0.002, 0.87, 0.91, 0.91], pointNow)
      state.thumb = between(
        relaxed,
        [
          [-19, -22, -12],
          [-8, -21, -29],
          [11, -10, -25],
        ],
        pointNow,
      )
      state.at = [
        center + 8 * scale + 21 * (1 - press),
        -13 + 17 * scale + 42 * press * (1 - press),
        -200 +
          179.7 * scale +
          109 * (1 - press) -
          6 * sink +
          (cfg.sex === 'female' ? 3.45 : 0) +
          [0, 0.65, 2.28, 1.85][cfg.glove],
      ]
      state.rot = [-9 * (1 - press), 5 * (1 - press), -14 * (1 - press)]
      break
    }
    case 'key': {
      let turn = arc(t, 0.279, 0.453, 0.57, 0.752),
        insert = arc(t, 0.046, 0.241, 0.797, 0.97)
      let pos = [center - 44, 0, -116 - 54 * insert]
      let click = arc(t, 0.391, 0.439, 0.457, 0.505)
      placement(pos, [0, 0, -63 * turn - 3 * click])
      lineUp(state, 1, cfg, true)
      state.rot = prop.rot
      state.at = attached(pos, state.rot, cfg.sex === 'female' ? [-43, -46.5, -86] : [-43.5, -52, -98])
      state.elbow = [13 + turn * 3, 9]
      break
    }
    case 'phone':
      handset(state, prop, t, cfg, scale)
      return { state, prop }
    case 'climb':
      climb(state, prop, t, side, grip)
      return { state, prop }
    case 'carry': {
      const reach = arc(t, 0.012, 0.19, 0.811, 0.988)
      const grasp = arc(t, 0.107, 0.233, 0.756, 0.893)
      const lift = arc(t, 0.239, 0.406, 0.59, 0.751)
      const pull = arc(t, 0.271, 0.461, 0.536, 0.715)
      const settle = arc(t, 0.371, 0.416, 0.418, 0.494)
      placement([0, -103 + 129 * lift + 4 * settle + 2 * pull * s(3 * a), -142 + 69 * pull])
      prop.size = 1
      const pad = [0, 0.65, 2.25, 1.87][cfg.glove]
      const open = 1 - reach,
        slack = 1 - grasp
      state.rot = [0, 0, -90 + 13 * open]
      state.at = [
        137 + 38.8 * scale + 52 * open + pad * 0.89 + 3 * slack,
        prop.at[1] + 6 + 56 * open,
        prop.at[2] + 82 + 47 * scale + 29 * open + pad * 0.63 + 5 * (1 - scale),
      ]
      state.f = blend(rest, [0.255, 0.128, 0.112, 0.125, 0.143], grasp)
      // Brace the near face with the thumb pads and load the side walls
      // before lifting. Clear the near corner first when letting go.
      const brace = [
        [-17, -26, 14.02 + (1 - scale) * 9 - pad * 0.24],
        [-8, -35, -1.35],
        [3, -26, -18.1 - (1 - scale) * 19 + pad * 0.04],
      ]
      const spread = [
        [-21, -19, 5],
        [-18, -23, 3],
        [-7, -20, -8],
      ]
      state.thumb = between(between(relaxed, spread, arc(t, 0.002, 0.124, 0.881, 0.995)), brace, grasp)
      state.opposition = 9 * grasp
      state.bends = [null, [23.1, 14, 5], [23, 15, 6], [26.1, 19, 7], [33.8, 23, 8]].map((v, i) =>
        i
          ? blend(
              [8, 16, 25],
              v,
              arc(t, 0.096 + i * 0.008, 0.197 + i * 0.007, 0.769 + i * 0.003, 0.899 + i * 0.004),
            )
          : null,
      )
      state.elbow = [11 + lift * 11 + settle, 12 + 3 * open]
      break
    }
    case 'drive': {
      const angle = curve(t, [
        [0, 0],
        [0.204, 32],
        [0.308, 28],
        [0.538, -16],
        [0.695, -33],
        [0.8, -18],
        [0.927, 3],
        [1, 0],
      ])
      const pos = [0, 0, -133]
      placement(pos, [0, 0, angle])
      prop.size = 1
      let theta = angle * d * side
      grip([148 * c(theta), 148 * s(theta), -133], [0, 0, -90 + angle * side], 17)
      state.elbow = [22 + 17 * s(theta), 12 + 7 * s(theta)]
      break
    }

    case 'type':
      typing(state, prop, t, side, cfg)
      return { state, prop }
  }
  const pitch = state.rot[0]
  state.elbow ??= [
    pitch + clamp((23 - pitch) * 0.83, -28, 30),
    state.rot[1] + clamp(12 - state.rot[1], -11, 11),
  ]
  return { state, prop }
}
export function propPose(group, action, p, side) {
  group.position.fromArray(p.at).multiplyScalar(0.001)
  group.position.x *= side
  group.rotation.set(p.rot[0] * d, p.rot[1] * side * d, p.rot[2] * side * d, 'YXZ')
  group.scale.set(side * 0.001 * p.size, 0.001 * p.size, 0.001 * p.size)
  if (action.key === 'lever') group.getObjectByName('Escutcheon').rotation.z = -p.rot[2] * d
  if (action.key === 'key') {
    const lock = group.getObjectByName('Lock')
    lock.position.z = (-170 - p.at[2]) / p.size - 21
    lock.rotation.z = -p.rot[2] * d
    lock.getObjectByName('Slot').rotation.z = p.rot[2] * d
  }
  if (action.key === 'phone') {
    const list = group.getObjectByName('Feed')
    if (list) list.position.y = 23 * stroke(p.phase).scroll
  }
  if (action.key === 'type') keysAt(group, p.phase, p.which)
  if (action.key === 'climb') rungsAt(group, p.phase)
  if (action.key === 'button') group.getObjectByName('Plate').position.z = 6 * p.down
}
