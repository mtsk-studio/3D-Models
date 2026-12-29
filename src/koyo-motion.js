// Sample independent channels from Kōyō's seven authored animation clips.
export function shrineMotion(object, animations) {
  const clips = Object.fromEntries(
    animations.map((clip) => {
      const tracks = clip.tracks.map((track) => {
        const [name, key] = track.name.split('.')
        const target = object.getObjectByName(name)[key]
        const curve = track.createInterpolant()
        return (t) => target.fromArray(curve.evaluate(t))
      })
      return [
        clip.name,
        {
          duration: clip.duration,
          sample(t) {
            for (const apply of tracks) apply(t)
          },
        },
      ]
    }),
  )
  const { bindings } = object.getObjectByName('Koyo').userData.controls
  const state = {}
  const clipFor = (id, alternate = false) => clips[bindings[id][alternate ? 'alternate' : 'start']]
  function toggle(id, value) {
    state[id] = value
    if (id === 'lights' || id === 'petals') {
      const clip = clipFor(id, id === 'lights' ? value : !value)
      clip.sample(id === 'lights' ? clip.duration : state.elapsed)
    }
  }
  function reset() {
    state.elapsed = 0
    state.doors = false
    state.progress = 0
    state.bell = null
    clipFor('bell').sample(0)
    clipFor('doors').sample(0)
    toggle('lights', true)
    toggle('petals', false)
  }
  function advance(dt) {
    let shadow = false
    if (state.progress !== Number(state.doors)) {
      const clip = clipFor('doors', !state.doors)
      state.progress = Math.max(
        0,
        Math.min(1, state.progress + ((state.doors ? 1 : -1) * dt) / clip.duration),
      )
      clip.sample((state.doors ? state.progress : 1 - state.progress) * clip.duration)
      shadow = true
    }
    if (state.petals) {
      const clip = clipFor('petals')
      state.elapsed = (state.elapsed + dt) % clip.duration
      clip.sample(state.elapsed)
    }
    if (state.bell !== null) {
      const clip = clipFor('bell')
      clip.sample(state.bell)
      if (state.bell >= clip.duration) state.bell = null
      shadow = true
    }
    return shadow
  }
  reset()
  return { state, advance, reset, toggle }
}
