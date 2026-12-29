import { MathUtils } from 'three'

// Keep the drive train on one signed clock. Stopping the wheels must leave
// the crossheads in phase and let the exhaust run on its own clock.
export function locomotiveMotion(object, animations, reduced = false) {
  const { bindings, defaults } = object.getObjectByName('Midnight_Express').userData.controls
  const clips = new Map(
    animations.map((clip) => {
      const apply = clip.tracks.map((track) => {
        const [name, key] = track.name.split('.')
        const value = object.getObjectByName(name)[key]
        const curve = track.createInterpolant()
        return (time) => value.fromArray(curve.evaluate(time))
      })
      return [
        clip.name,
        {
          duration: clip.duration,
          sample(t) {
            for (const fn of apply) fn(t)
          },
        },
      ]
    }),
  )
  const drive = clips.get(bindings.drive.start)
  const exhaust = clips.get(bindings.steam.alternate)
  const state = {}
  function setSystem(id, on) {
    state[id] = on
    if (id === 'drive') return
    const clip = clips.get(bindings[id][on ? 'alternate' : 'start'])
    clip.sample(on && id === 'steam' ? state.vapour : clip.duration)
  }
  function seek(fraction) {
    state.position = MathUtils.clamp(fraction, 0, 1)
    drive.sample(state.position * drive.duration)
  }
  function reset() {
    Object.assign(state, { speed: 1, direction: 1, vapour: 0 })
    seek(0)
    for (const id of Object.keys(defaults))
      setSystem(id, defaults[id] && !(reduced && (id === 'drive' || id === 'steam')))
  }
  function advance(dt) {
    if (state.drive)
      seek(
        MathUtils.euclideanModulo(
          state.position + (dt * state.direction * state.speed) / drive.duration,
          1,
        ),
      )
    if (state.steam) {
      state.vapour = (state.vapour + dt) % exhaust.duration
      exhaust.sample(state.vapour)
    }
    return state.drive || state.steam
  }
  reset()
  return { state, reset, setSystem, advance, seek }
}
