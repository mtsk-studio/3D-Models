import { MathUtils, Quaternion, Vector3 } from 'three'

export const sides = ['Port', 'Starboard']
export const drives = ['Main', ...sides]
export const joints = ['Shoulder', 'Elbow', 'Wrist', 'Roll']

// Sample the GLB's quaternion tracks directly so reversing mid-stroke, moving a
// single joint or stopping one propeller never resets an unrelated mechanism.
export function createRig(object, animations) {
  const node = (name) => {
    const joint = object.getObjectByName(name)
    if (!joint) throw Error('Missing Aegis node ' + name)
    return joint
  }
  const rest = new Map()
  const clips = Object.fromEntries(
    animations.map((clip) => {
      const tracks = clip.tracks.map((track) => {
        const bone = node(track.name.split('.')[0])
        rest.set(bone, bone.quaternion.clone())
        const curve = track.createInterpolant()
        return (t) => bone.quaternion.fromArray(curve.evaluate(t)).normalize()
      })
      return [
        clip.name,
        {
          duration: clip.duration,
          play: (fraction) => {
            for (const apply of tracks) apply(fraction * clip.duration)
          },
        },
      ]
    }),
  )
  const state = { speed: 0, enabled: new Set(), hatch: 0, open: false, arms: {} }
  const phases = new Map()
  const axes = { x: new Vector3(1, 0, 0), z: new Vector3(0, 0, 1) }
  const q = new Quaternion()
  function reset() {
    for (const [bone, pose] of rest) bone.quaternion.copy(pose)
    state.speed = state.hatch = 0
    state.open = false
    for (const drive of drives) {
      state.enabled.add(drive)
      phases.set(drive, 0)
    }
    for (const side of sides) {
      const { rest, min, max } = node(side + '_JawUpper').userData
      const grip = (rest - max) / (min - max)
      state.arms[side] = { retrieve: null, grip, target: grip }
    }
  }
  reset()
  function limits(side, joint) {
    return node(side + '_' + joint).userData
  }
  function setJoint(side, joint, value) {
    const bone = node(side + '_' + joint)
    const info = bone.userData
    const angle = MathUtils.clamp(value, info.min, info.max)
    bone.quaternion.copy(rest.get(bone)).multiply(q.setFromAxisAngle(axes[info.axis], angle - info.rest))
  }
  function angle(side, joint) {
    const bone = node(side + '_' + joint)
    const info = bone.userData
    q.copy(rest.get(bone)).invert().multiply(bone.quaternion)
    return info.rest + 2 * Math.atan2(q[info.axis], q.w)
  }
  function retrieve(side) {
    const arm = state.arms[side]
    arm.retrieve = 0
    arm.start = new Map(
      [...rest.keys()]
        .filter((b) => b.name.startsWith(side + '_'))
        .map((b) => [b, b.quaternion.clone()]),
    )
  }
  function advance(dt) {
    let moving = false
    if (state.speed && state.enabled.size) {
      const direction = state.speed > 0 ? 1 : -1
      const combined =
        state.enabled.size === drives.length && drives.every((d) => phases.get(d) === phases.get('Main'))
      for (const drive of state.enabled) {
        const t = MathUtils.euclideanModulo(phases.get(drive) + (dt * state.speed) / 100, 1)
        phases.set(drive, t)
        if (!combined) clips['Prop_' + drive + '_Loop'].play(t)
      }
      if (combined) {
        const phase = phases.get('Main')
        if (direction === 1) clips.Cruise.play(phase)
        else clips.Reverse.play(1 - phase)
      }
      moving = true
    }
    if (state.hatch !== Number(state.open)) {
      const clip = clips[state.open ? 'Open_Hatch' : 'Close_Hatch']
      state.hatch = MathUtils.clamp(state.hatch + ((state.open ? 1 : -1) * dt) / clip.duration, 0, 1)
      clip.play(state.open ? state.hatch : 1 - state.hatch)
      moving = true
    }
    for (const side of sides) {
      const arm = state.arms[side]
      if (arm.retrieve !== null) {
        const clip = clips[side + '_Retrieve']
        arm.retrieve += dt
        clip.play(Math.min(1, arm.retrieve / clip.duration))
        if (arm.retrieve < 0.2)
          for (const [bone, start] of arm.start) bone.quaternion.slerp(start, 1 - arm.retrieve / 0.2)
        const { min, max } = limits(side, 'JawUpper')
        arm.grip = arm.target = MathUtils.clamp((angle(side, 'JawUpper') - max) / (min - max), 0, 1)
        if (arm.retrieve >= clip.duration) arm.retrieve = null
        moving = true
      } else if (arm.target !== arm.grip) {
        const opening = arm.target > arm.grip
        const clip = clips[side + (opening ? '_Open' : '_Close')]
        arm.grip = opening
          ? Math.min(arm.target, arm.grip + dt / clip.duration)
          : Math.max(arm.target, arm.grip - dt / clip.duration)
        clip.play(opening ? arm.grip : 1 - arm.grip)
        moving = true
      }
    }
    return moving
  }
  return { node, state, limits, setJoint, angle, reset, retrieve, advance }
}
