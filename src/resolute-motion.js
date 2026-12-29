import { MathUtils } from 'three'

export const groups = {
  Main: { role: 'battery', recoil: 'Salvo', angle: 88 },
  Secondary: { role: 'secondary', recoil: 'Secondary_fire', angle: 22 },
  AA: { role: 'aa', recoil: 'Deck_fire', angle: 29 },
}
const discharges = Object.values(groups).map((g) => g.recoil)
const bank = (role) => Object.keys(groups).find((name) => groups[name].role === role)

// Keep each authored clip on its own clock. Traverse and elevation each
// address three batteries, so a manual override only takes over its group.
export function shipMotion(object, animations, reduced = false) {
  const clips = new Map(),
    rest = new Map(),
    joints = []
  object.traverse((node) => {
    const joint = node.userData.joint
    if (!joint) return
    const group = bank(joint.role) || bank(node.parent.userData.joint?.role)
    joints.push({ node, group, ...joint })
  })
  const byNode = new Map(joints.map((j) => [j.node, j]))
  for (const clip of animations) {
    const targets = clip.tracks.map((track) => {
      const [name, prop] = track.name.split('.')
      const node = object.getObjectByName(name)
      const target = node[prop]
      rest.set(target, target.clone())
      const sample = track.createInterpolant()
      return {
        group: byNode.get(node)?.group,
        apply(time) {
          target.fromArray(sample.evaluate(time))
        },
      }
    })
    const split = clip.name === 'Traverse' || clip.name === 'Elevate'
    for (const group of split ? Object.keys(groups) : [null]) {
      const key = group ? clip.name + group : clip.name
      clips.set(key, {
        time: 0,
        duration: clip.duration,
        targets: targets.filter((t) => !group || t.group === group),
      })
    }
  }
  const active = new Set()
  const state = {}
  function reset() {
    for (const [value, original] of rest) value.copy(original)
    active.clear()
    for (const c of clips.values()) c.time = 0
    Object.assign(state, { speed: 100, helm: 0, roll: 0, tail: 0, crane: 0, paused: false })
    for (const name in groups) state[name] = { turn: 0, lift: 0 }
    if (!reduced) for (const name of ['Underway', 'Scan', 'Ensign']) active.add(name)
  }
  function play(key, enabled = true) {
    const c = clips.get(key)
    if (enabled) {
      if (discharges.includes(key)) c.time = 0
      state.paused = false
      active.add(key)
    } else active.delete(key)
  }
  function manual(field, value, group) {
    const clip = {
      helm: 'Steer',
      roll: 'Flight_check',
      tail: 'Flight_check',
      crane: 'Hoist',
      turn: 'Traverse' + group,
      lift: 'Elevate' + group,
    }[field]
    play(clip, false)
    const params = group ? state[group] : state
    params[field] = value
    for (const j of joints) {
      if (group && j.group !== group) continue
      let angle
      if (field === 'helm' && ['wheel', 'helm'].includes(j.role)) angle = (value / 32) * j.upper
      if (field === 'crane' && j.role === 'crane') angle = MathUtils.degToRad(value)
      if ((field === 'roll' || field === 'tail') && j.role === 'flaps')
        angle = MathUtils.degToRad(state.roll) * (j.node.name === 'Aileron_P' ? -1 : 1)
      if ((field === 'roll' || field === 'tail') && j.role === 'flightTail')
        angle = MathUtils.degToRad(state.tail)
      if (field === 'turn' && j.role === groups[group].role)
        angle = MathUtils.degToRad(value) * (j.node.name === 'Battery_3' ? -1 : 1)
      if (field === 'lift' && j.role === 'elevation') angle = MathUtils.degToRad(value)
      if (angle !== undefined) {
        // Euler conversion can flip the other two axes on an aft-facing mount.
        j.node.rotation.set(0, 0, 0)
        j.node.rotation[j.axis] = j.rest + MathUtils.clamp(angle, j.lower, j.upper)
      }
    }
  }
  function advance(dt) {
    if (state.paused || !active.size) return false
    for (const key of active) {
      const c = clips.get(key)
      c.time += dt * (key === 'Underway' ? state.speed / 100 : 1)
      if (discharges.includes(key) && c.time >= c.duration) {
        active.delete(key)
        c.time = 0
      }
      c.time = MathUtils.euclideanModulo(c.time, c.duration)
      for (const t of c.targets) t.apply(c.time)
    }
    return active.size > 0
  }
  reset()
  return { state, active, clips, joints, manual, advance, play, reset }
}

// The GLB stores obstacle centers and full footprints on the lower deck.
// Slide along a wall if only one axis of a diagonal step is blocked.
export function walkDeck(point, dx, dz, obstacles) {
  function clear(x, z) {
    return (
      Math.abs(x) < 59.6 &&
      Math.abs(z) < 11.65 &&
      !obstacles.some(
        ([cx, cz, w, d]) => Math.abs(cx - x) < w / 2 + 0.26 && Math.abs(cz - z) < d / 2 + 0.26,
      )
    )
  }
  const count = Math.ceil(Math.hypot(dx, dz) / 0.15)
  for (let i = 0; i < count; i++) {
    if (clear(point.x + dx / count, point.z)) point.x += dx / count
    if (clear(point.x, point.z + dz / count)) point.z += dz / count
  }
}
