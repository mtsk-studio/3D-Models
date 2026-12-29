import { Euler, MathUtils, Quaternion } from 'three'

export const motions = ['Idle', 'Wave', 'Walk', 'Scan']
export const joints = [
  ['turn', 'Head turn', -45, 45],
  ['nod', 'Nod', -10, 12],
  ['tilt', 'Tilt', -10, 6],
  ['left', 'Left arm', 0, 85],
  ['right', 'Right arm', 0, 85],
  ['bendL', 'Left elbow', 0, 75],
  ['bendR', 'Right elbow', 0, 75],
]

// All movement comes from the downloaded file. Sampling in layers lets a visitor
// wink or extend the aerial even while paused on a single frame of the walk.
export function pipMotion(object, animations) {
  const rest = new Map()
  const clips = new Map(
    animations.map((clip) => {
      const apply = clip.tracks.map((track) => {
        const [name, attribute] = track.name.split('.')
        const target = object.getObjectByName(name)[attribute]
        rest.set(target, target.clone())
        const interpolant = track.createInterpolant()
        return (time) => target.fromArray(interpolant.evaluate(time))
      })
      return [clip.name, { duration: clip.duration, sample: (t) => apply.forEach((fn) => fn(t)) }]
    }),
  )
  const state = {}
  const q = new Quaternion(),
    euler = new Euler()
  function turn(joint, x, y, z) {
    joint.quaternion.multiply(
      q.setFromEuler(
        euler.set(x * MathUtils.DEG2RAD, y * MathUtils.DEG2RAD, z * MathUtils.DEG2RAD, 'YXZ'),
      ),
    )
  }
  const head = object.getObjectByName('Head')
  const limbs = ['L', 'R'].map((side) => [
    object.getObjectByName('Shoulder_' + side),
    object.getObjectByName('Elbow_' + side),
  ])
  // Bounding spheres from a folded arm do not enclose the hand during a wave.
  object.traverse((node) => {
    if (node.isSkinnedMesh) node.frustumCulled = false
  })
  function reset() {
    Object.assign(state, {
      motion: 'Idle',
      progress: 0,
      speed: 1,
      playing: false,
      pose: null,
      expression: null,
      extended: true,
      retraction: 0,
    })
  }
  reset()
  function advance(dt) {
    for (const [target, initial] of rest) target.copy(initial)
    const clip = clips.get(state.motion)
    if (state.pose) {
      const p = state.pose
      turn(head, p.nod, p.turn, p.tilt)
      for (let i = 0; i < 2; i++) {
        const [shoulder, elbow] = limbs[i]
        const angle = i ? -p.right : p.left
        turn(shoulder, -0.15 * Math.abs(angle), 0, angle)
        turn(elbow, i ? -p.bendR : -p.bendL, 0, 0)
      }
    } else {
      if (state.playing) state.progress = (state.progress + (dt * state.speed) / clip.duration) % 1
      clip.sample(state.progress * clip.duration)
    }
    if (state.expression) {
      const gesture = clips.get(state.expression.name)
      state.expression.t += dt
      if (state.expression.t >= gesture.duration) state.expression = null
      else gesture.sample(state.expression.t)
    }
    const slide = clips.get('Retract'),
      target = state.extended ? 0 : slide.duration
    state.retraction = MathUtils.clamp(state.retraction + (state.extended ? -dt : dt), 0, slide.duration)
    slide.sample(state.retraction)
    return Boolean(state.playing || state.expression || target !== state.retraction)
  }
  return { state, advance, reset }
}
