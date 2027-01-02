// The build embeds all four clips, including for file:// and gallery blob URLs.
const clips = ['__AWAKENED__', '__ECLIPSE__', '__SUPERNOVA__', '__LIGHTNING__']
export function sound(button) {
  let ctx,
    ready,
    muted = false,
    paused = false,
    index = 1,
    serial = 0,
    bed = [],
    discharge,
    hit,
    startedAt
  const icon = button.querySelector('path')
  function display() {
    button.setAttribute('aria-pressed', String(!muted && !!ctx))
    const off = muted || !ctx
    button.title = off ? 'Enable sound (M)' : 'Mute sound (M)'
    button.setAttribute('aria-label', button.title)
    icon.setAttribute(
      'd',
      'M3 9h4l5-4v14l-5-4H3Z ' + (off ? 'M16 9l6 6m0-6-6 6' : 'M16 8q4 4 0 8M19 5q7 7 0 14'),
    )
  }
  function voice(buffer, loop, electric = false) {
    const src = ctx.createBufferSource(),
      bus = ctx.createGain()
    src.buffer = buffer
    src.loop = loop
    bus.gain.value = 0
    src.connect(bus).connect(ctx.destination)
    if (electric) {
      src.loopStart = 2.5
      src.loopEnd = 7
    }
    src.start()
    return { src, bus }
  }
  function volume(channel, v, fade) {
    let gain = channel.bus.gain,
      t = ctx.currentTime
    gain.cancelScheduledValues(t)
    gain.setValueAtTime(gain.value, t)
    gain.linearRampToValueAtTime(v, t + fade)
  }
  async function update(replay = false) {
    if (!ctx) return
    let ticket = ++serial
    try {
      if (paused || document.hidden) {
        await ctx.suspend()
        return
      }
      if (ctx.state !== 'running') await ctx.resume()
      let samples = await ready
      if (ticket !== serial || ctx.state === 'closed') return
      if (!bed.length) bed = samples.slice(0, 2).map((buf) => voice(buf, true))
      const [low, rough] = [
        [0, 0],
        [0.72, 0],
        [0.22, 0.69],
        [0.43, 0.17],
      ][index]
      volume(bed[0], muted ? 0 : low, 0.21)
      volume(bed[1], muted ? 0 : rough, 0.24)
      if (hit && (index !== 3 || replay)) {
        volume(hit, 0, 0.075)
        hit.src.stop(ctx.currentTime + 0.08)
        volume(discharge, 0, 0.045)
        discharge.src.stop(ctx.currentTime + 0.05)
        startedAt = undefined
        hit = null
      }
      if (index === 3 && replay) {
        hit = voice(samples[2], false)
        discharge = voice(samples[3], true, true)
        startedAt = ctx.currentTime
      }
      if (hit) {
        volume(hit, muted ? 0 : 0.56, 0.025)
        volume(discharge, muted ? 0 : 0.76, 0.025)
      }
    } catch (e) {
      console.warn('Sound unavailable', e)
      muted = true
      display()
    }
  }
  function unlock() {
    if (ctx) return
    ctx = new AudioContext()
    ready = Promise.all(
      clips.map((data) =>
        ctx.decodeAudioData(Uint8Array.from(atob(data), (v) => v.charCodeAt(0)).buffer),
      ),
    )
    display()
    update()
  }
  const gesture = (e) => {
    if (!button.contains(e.target) && !ctx) unlock()
  }
  addEventListener('pointerdown', gesture)
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM') gesture(e)
  })
  button.onclick = () => {
    if (!ctx) {
      unlock()
      return
    }
    muted = !muted
    display()
    update()
  }
  document.addEventListener('visibilitychange', () => update())
  display()
  return {
    elapsed() {
      return startedAt === undefined || ctx.state !== 'running' ? null : ctx.currentTime - startedAt
    },
    select(i) {
      index = i
      update(true)
    },
    pause(value) {
      paused = value
      update()
    },
    dispose() {
      serial++
      ctx?.close()
    },
  }
}
