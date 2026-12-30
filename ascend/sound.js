// Procedural machinery acoustics. No audio files or remote connections.
export function acoustics() {
  let ctx,
    master,
    enabled = true,
    bank = []
  function init() {
    if (!enabled) return
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume()
      return
    }
    if (!window.AudioContext) return
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = 0.48
    master.connect(ctx.destination)
    for (const type of ['sine', 'sine', 'sine', 'triangle', 'sine']) {
      let osc = ctx.createOscillator(),
        v = ctx.createGain()
      osc.type = type
      osc.connect(v)
      v.connect(master)
      v.gain.value = 0
      osc.start()
      bank.push({ osc, v })
    }
  }
  function hit(freq, dur, strength, dt = 0, type = 'sine') {
    if (!ctx || !enabled) return
    const t = ctx.currentTime + dt,
      osc = ctx.createOscillator(),
      v = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, t)
    osc.connect(v)
    v.connect(master)
    v.gain.setValueAtTime(0.00001, t)
    v.gain.exponentialRampToValueAtTime(strength, t + 0.007)
    v.gain.exponentialRampToValueAtTime(0.00001, t + dur)
    osc.start(t)
    osc.stop(t + dur + 0.01)
  }
  function cue(evt, s) {
    if (evt === 'Click') {
      hit(840, 0.085, 0.15)
      hit(180, 0.069, 0.15, 0.019, 'triangle')
    }
    if (evt === 'Chime') {
      for (let i = 0; i < (s.dir < 0 ? 2 : 1); i++) {
        hit(794, 1.67, 0.19, i * 0.28)
        hit(1705, 0.81, 0.037, i * 0.28)
        hit(2313, 0.35, 0.012, i * 0.28)
      }
    }
    if (evt === 'Alarm' || evt === 'Overload')
      for (let i = 0; i < 4; i++) {
        hit(1040, 0.32, 0.16, 0.23 * i, 'triangle')
        hit(931, 0.31, 0.11, 0.23 * i)
      }
    if (evt === 'Obstruction') hit(550, 0.26, 0.15)
    if (['Travel', 'Locking', 'Leveling', 'Open', 'Starting'].includes(evt)) {
      hit(94, 0.29, 0.19, 0, 'triangle')
      hit(205, 0.135, 0.088, 0.05, 'triangle')
    }
  }
  function update(s) {
    if (!ctx) return
    let v = Math.abs(s.v),
      d = Math.abs(s.doorV)
    let f = [48 + v * 24, 131 + v * 98, 65 + d * 144, 112, 61],
      a = [v * 0.054, v * 0.009, d * 0.105, d * 0.04, s.fan ? 0.052 : 0]
    bank.forEach(({ osc, v }, i) => {
      osc.frequency.setTargetAtTime(f[i], ctx.currentTime, 0.04)
      v.gain.setTargetAtTime(a[i], ctx.currentTime, 0.05)
    })
  }
  return {
    init,
    cue,
    update,
    toggle() {
      enabled = !enabled
      init()
      if (master) master.gain.value = enabled ? 0.48 : 0
      return enabled
    },
  }
}
