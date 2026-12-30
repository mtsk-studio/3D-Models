// ASCEND • single car, collective selective control. Metres, seconds and kilograms.
// Deterministic simulation for games and training visuals only.
export function layout(upper = 4, basements = 1) {
  if (
    !Number.isInteger(upper) ||
    !Number.isInteger(basements) ||
    upper < 0 ||
    upper > 50 ||
    basements < 0 ||
    basements > 10 ||
    upper + basements < 1
  )
    throw RangeError('Use 0–50 upper floors, 0–10 basements and at least one stop outside G.')
  const levels = [],
    places = []
  const tenants = ['Lobby', 'Gallery', 'Studios', 'Offices', 'Sky Club', 'Suites', 'Terrace']
  for (let i = -basements; i <= upper; i++) {
    levels.push(i < 0 ? (basements === 1 ? 'B' : 'B' + -i) : i === 0 ? 'G' : String(i))
    places.push(
      i < 0
        ? 'Parking'
        : tenants[i] || (i === upper ? 'Sky Deck' : i % 10 === 0 ? 'Lounge' : 'Level ' + i),
    )
  }
  return { levels, places, n: levels.length, ground: basements, upper }
}
export const pitch = 3.6,
  capacity = 1000,
  carMass = 1360,
  weightMass = 1810,
  radius = 0.85
export const maxSpeed = 1.65,
  ramp = 0.5,
  acceleration = 1.1,
  jerk = acceleration / ramp
const T = maxSpeed / acceleration + ramp,
  stopDistance = (T * maxSpeed) / 2
const { abs, min, max, sign } = Math
const positive = (x) => max(0, x)
function rampUp(t) {
  const u = positive(t - ramp),
    w = positive(t - T + ramp)
  return [
    (jerk * (t ** 3 - u ** 3 - w ** 3)) / 6,
    (jerk * (t * t - u * u - w * w)) / 2,
    jerk * (t - u - w),
  ]
}
// Every complete storey accommodates both jerk-limited ramps and a cruise segment.
// Changing the end point during acceleration or cruise preserves x, v and a.
export function profile(distance, t) {
  const total = distance / maxSpeed + T
  if (t <= 0) return [0, 0, 0]
  if (t >= total) return [distance, 0, 0]
  if (t < T) return rampUp(t)
  if (t <= total - T) return [stopDistance + maxSpeed * (t - T), maxSpeed, 0]
  const [s, v, a] = rampUp(total - t)
  return [distance - s, v, -a]
}
export function elevator(n = 6, emit = () => {}, ground = 1) {
  const { upper, levels, places } = layout(n - ground - 1, ground)
  const s = {
    n,
    ground,
    upper,
    levels,
    places,
    floor: ground,
    indicator: ground,
    y: pitch * ground,
    v: 0,
    a: 0,
    dir: 0,
    phase: 'Open',
    door: 1,
    doorV: 0,
    load: 225,
    beam: false,
    occupant: false,
    fan: false,
    alarm: 0,
    locks: false,
    lockStroke: 0,
    brake: true,
    brakeStroke: 1,
    queue: Array(n).fill(0),
    target: null,
    elapsed: 0,
  }
  let dwell = Infinity,
    wait = 0,
    origin = 0,
    travel = 0
  const any = () => s.queue.some(Boolean)
  const valid = (i) => Number.isInteger(i) && i >= 0 && i < n
  const ahead = (i, d) => s.queue.some((q, k) => q && (k - i) * d > 0)
  const same = (i, d) => s.queue[i] & (1 | (d > 0 ? 2 : 4))
  const allowed = (i, d) => same(i, d) || (!ahead(i, d) && s.queue[i])
  function serve() {
    const i = s.floor
    if (!ahead(i, s.dir)) {
      if (s.queue[i] & 6) s.dir = s.queue[i] & 2 ? 1 : -1
      else if (ahead(i, -s.dir)) s.dir = -s.dir
      else s.dir = 0
    }
    s.queue[i] &= s.dir ? (s.dir > 0 ? 4 : 2) : 0
    s.target = null
  }
  function plan() {
    if (!any()) return null
    if (!s.dir) {
      const nearest = s.queue.map((q, i) => (q ? abs(i - s.floor) : Infinity))
      s.dir = sign(nearest.indexOf(min(...nearest)) - s.floor)
    }
    if (allowed(s.floor, s.dir) || (!s.dir && s.queue[s.floor])) return s.floor
    if (!ahead(s.floor, s.dir)) s.dir *= -1
    for (let i = s.floor + s.dir; valid(i) && s.dir; i += s.dir) if (allowed(i, s.dir)) return i
    return s.queue[s.floor] ? s.floor : null
  }
  function mode(m) {
    if (m !== s.phase) {
      s.phase = m
      emit(m, s)
    }
  }
  function blocked() {
    return s.beam || s.occupant || s.load > capacity
  }
  function open() {
    if (!s.brake || s.phase === 'Leveling' || s.phase === 'Travel') return false
    serve()
    s.locks = false
    dwell = 4.1
    if (s.phase !== 'Open') mode('Opening')
    return true
  }
  function close() {
    if (s.phase !== 'Open' || blocked()) return false
    dwell = 0
    mode('Closing')
    return true
  }
  function call(i, d = 0) {
    if (!valid(i) || ![0, 1, -1].includes(d) || !valid(i + d)) return false
    const bit = d === 0 ? 1 : d === 1 ? 2 : 4
    s.queue[i] |= bit
    if (i === s.floor && s.phase === 'Leveling' && (!d || d === s.dir || !s.dir)) {
      serve()
      return true
    }
    if (
      i === s.floor &&
      s.brake &&
      s.phase !== 'Leveling' &&
      s.phase !== 'Travel' &&
      (!d || !s.dir || d === s.dir || !ahead(i, s.dir))
    ) {
      open()
    } else if (s.phase === 'Open') dwell = min(dwell, 2.5)
    if (
      s.phase === 'Travel' &&
      (i * pitch - s.y) * s.dir > stopDistance + 0.035 &&
      (s.target - i) * s.dir > 0 &&
      same(i, s.dir)
    ) {
      s.target = i
    }
    return true
  }
  function press(code) {
    if (code === 'open') return open()
    if (code === 'close') return close()
    if (code === 'fan') {
      s.fan = !s.fan
      return true
    }
    if (code === 'alarm') {
      s.alarm = 2
      emit('Alarm', s)
      return true
    }
    return call(code)
  }
  function setLoad(kg) {
    if (s.phase !== 'Open' || !Number.isFinite(kg) || kg < 0 || kg > 1400) return false
    s.load = kg
    return true
  }
  function step(dt) {
    s.elapsed += dt
    s.alarm = max(0, s.alarm - dt)
    const engaging = s.locks || s.phase === 'Locking'
    s.lockStroke = max(0, min(1, s.lockStroke + (engaging ? dt : -dt) / 0.18))
    s.brakeStroke = max(0, min(1, s.brakeStroke + (s.brake && s.phase !== 'Starting' ? dt : -dt) / 0.23))
    switch (s.phase) {
      case 'Open':
        if (!any()) s.dir = 0
        if (blocked()) dwell = max(dwell, 2.5)
        else if ((dwell -= dt) <= 0) close()
        break
      case 'Closing':
      case 'Opening': {
        if (s.phase === 'Closing' && blocked()) {
          open()
          emit('Obstruction', s)
        }
        if (s.phase === 'Opening' && s.lockStroke > 0) break
        const goal = s.phase === 'Opening' ? 1 : 0,
          dir = goal ? 1 : -1
        const dist = abs(goal - s.door),
          a = 2.15
        const want = dir * min(goal ? 0.74 : 0.57, Math.sqrt(2 * a * dist))
        s.doorV += max(-a * dt, min(a * dt, want - s.doorV))
        s.door = max(0, min(1, s.door + s.doorV * dt))
        if (s.door === goal) {
          s.doorV = 0
          if (goal) {
            mode('Open')
            dwell = 4.1
          } else {
            wait = 0.28
            mode('Locking')
          }
        }
        break
      }
      case 'Locking':
        if (blocked()) {
          open()
          break
        }
        if ((wait -= dt) <= 0) {
          s.locks = true
          mode('Closed')
        }
        break
      case 'Closed':
        if (any()) {
          s.target = plan()
          if (s.target === s.floor || s.target === null || blocked()) {
            open()
            break
          }
          s.dir = sign(s.target - s.floor)
          wait = 0.34
          mode('Starting')
        }
        break
      case 'Starting':
        if (blocked()) {
          open()
          break
        }
        s.target = plan()
        if (s.target === s.floor || s.target === null) {
          open()
          break
        }
        if ((wait -= dt) <= 0 && s.locks && s.lockStroke === 1 && s.brakeStroke === 0 && s.door === 0) {
          origin = s.y
          travel = 0
          s.brake = false
          mode('Travel')
        }
        break
      case 'Travel': {
        const dist = abs(s.target * pitch - origin)
        const [x, v, a] = profile(dist, (travel += dt))
        s.y = origin + s.dir * x
        s.v = s.dir * v
        s.a = s.dir * a
        const indicator = Math.round(s.y / pitch)
        if (s.indicator !== indicator) {
          s.indicator = indicator
          emit('Pass', s)
        }
        if (x >= dist) {
          s.y = s.target * pitch
          s.floor = s.indicator = s.target
          s.v = s.a = 0
          s.brake = true
          wait = 0.38
          serve()
          mode('Leveling')
          emit('Chime', s)
        }
        break
      }
      case 'Leveling':
        if ((wait -= dt) <= 0) {
          s.locks = false
          mode('Opening')
        }
    }
  }
  function tick(dt) {
    if (!Number.isFinite(dt) || dt < 0) throw RangeError('Invalid time step')
    while (dt > 1e-9) {
      const h = min(1 / 120, dt)
      step(h)
      dt -= h
    }
    return s
  }
  function telemetry() {
    const m = carMass + s.load,
      g = 9.81
    const traction = (m - weightMass) * g + (m + weightMass) * s.a + Math.sign(s.v) * 330
    return {
      counterY: (n - 1) * pitch - s.y + 0.12,
      rpm: (s.v * 30) / (Math.PI * radius),
      torque: traction * radius,
      kW: (traction * s.v) / 1000,
      carTension: m * (g + s.a),
      weightTension: weightMass * (g - s.a),
    }
  }
  return { s, tick, call, press, setLoad, telemetry, blocked }
}
