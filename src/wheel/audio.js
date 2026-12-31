// Original, noise-driven sound effects. Each contact band has an independent
// loop length so the surface doesn't repeat at the wheel's rotation rate.
function roadSurface(ctx) {
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const bands = []
  function layer(duration, q, low) {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duration), ctx.sampleRate)
    const out = buf.getChannelData(0)
    // Uneven asphalt excites the carcass in small, irregular bursts.
    // Shape the noise in the buffer so it needs no per-frame JS synthesis.
    let envelope = 1,
      goal = 1
    for (let i = 0; i < out.length; i++) {
      if (Math.random() < 28 / ctx.sampleRate) goal = 0.76 + Math.random() * 0.48
      envelope += (goal - envelope) * (180 / ctx.sampleRate)
      out[i] = (Math.random() * 2 - 1) * envelope
    }
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const cut = ctx.createBiquadFilter()
    cut.type = 'highpass'
    cut.frequency.value = low
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.Q.value = q
    const amp = ctx.createGain()
    amp.gain.value = 0
    src.connect(cut).connect(band).connect(amp).connect(master)
    src.start()
    bands.push(src)
    return (time, hz, gain, rate) => {
      band.frequency.setTargetAtTime(hz, time, 0.04)
      amp.gain.setTargetAtTime(gain, time, 0.035)
      src.playbackRate.setTargetAtTime(rate, time, 0.055)
    }
  }
  const body = layer(3.751, 0.86, 40),
    tread = layer(2.973, 3, 130),
    air = layer(4.093, 0.72, 670)
  const rub = layer(3.287, 1.15, 280),
    pad = layer(2.791, 62, 840),
    grit = layer(3.453, 4.2, 1100)
  return {
    set(speed, rpm, pressure, axle) {
      const t = ctx.currentTime,
        v = Math.min(1, speed / 440),
        s = Math.sqrt(v)
      const contact = Math.min(speed / 12, 1)
      const rate = 0.63 + 0.54 * s
      const pulse = (rpm / 60) * (axle === 'front' ? 64 : 68)
      const force = Math.sqrt(pressure) * contact
      const load = axle === 'rear' ? 1.07 : 1
      body(t, 91 + 127 * s, 0.98 * s * load, rate)
      tread(t, 180 + 0.83 * pulse, 0.2 * s * load, rate)
      air(t, 810 + 2110 * s, 0.123 * v, rate)
      rub(t, 510 + 1050 * s, 0.39 * force, rate)
      grit(t, 1900 + 1710 * s, 0.16 * force, rate)
      // Restrained narrow-band pad friction becomes clearer near a stop.
      pad(t, 2180 + 150 * s + 36 * pressure, (0.36 + 0.89 * (1 - s) ** 2) * force, 0.93 + 0.13 * s)
      master.gain.setTargetAtTime(0.77 * contact, t, 0.022)
    },
    quiet() {
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.014)
    },
    dispose() {
      for (const source of bands) source.stop()
      master.disconnect()
    },
  }
}

export function tireAudio(button, bench, signal) {
  let ctx,
    surface,
    idle,
    enabled = true,
    last = '',
    running = false
  function label() {
    const action = (enabled ? 'Mute' : 'Enable') + ' tire and brake sounds'
    button.setAttribute('aria-label', action)
    button.title = action
    button.setAttribute('aria-pressed', String(enabled))
  }
  function silence() {
    if (!ctx || !running) return
    running = false
    surface.quiet()
    last = ''
    idle = setTimeout(() => {
      if (!running && ctx.state === 'running') ctx.suspend().catch(() => {})
    }, 160)
  }
  function update() {
    if (!enabled || !bench.velocity || document.hidden) {
      silence()
      return
    }
    if (!ctx) return
    if (!running) {
      clearTimeout(idle)
      running = true
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
    }
    const pressure = bench.braking ? bench.pressure : 0
    const key = bench.axle + '/' + Math.round(bench.speed * 10) + '/' + pressure
    if (key === last) return
    surface.set(bench.speed, bench.rpm, pressure, bench.axle)
    last = key
  }
  function unlock() {
    if (!enabled || !window.AudioContext || signal.aborted) return
    try {
      if (!ctx) {
        ctx = new AudioContext({ latencyHint: 'interactive' })
        surface = roadSurface(ctx)
      }
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
      update()
    } catch {
      enabled = false
      button.hidden = true
      ctx?.close().catch(() => {})
      ctx = null
    }
  }
  button.hidden = !window.AudioContext
  label()
  button.onclick = () => {
    enabled = !enabled
    label()
    if (enabled && bench.velocity) unlock()
    else silence()
  }
  document.addEventListener('visibilitychange', update, { signal })
  return {
    unlock,
    update,
    dispose() {
      clearTimeout(idle)
      surface?.dispose()
      ctx?.close().catch(() => {})
    },
  }
}
