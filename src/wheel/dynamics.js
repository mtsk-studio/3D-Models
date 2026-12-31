// The speed display is the equivalent road speed at the nominal free radius.
// Source for 285/30 ZR20 and 355/25 ZR21, 440 km/h and full-brake stopping distances:
// https://bugatti-newsroom.imgix.net/6673edce31d99cf64fc74087/211122_BU_Chiron%20Super%20Sport_ENG.pdf
export const axles = {
  front: { label: 'Front', inches: 20, width: 285, aspect: 30, prefix: 'SS20', pistons: 'eight' },
  rear: { label: 'Rear', inches: 21, width: 355, aspect: 25, prefix: 'SS21', pistons: 'six' },
}
export function diameter(key) {
  const { inches, width, aspect } = axles[key]
  return inches * 0.0254 + (2 * width * aspect) / 100000
}
export const circumference = Math.PI * diameter('front')
export const maxSpeed = 440
export const toRPM = (kmh, axle = 'front') => ((kmh / 3.6) * 60) / (Math.PI * diameter(axle))

// Interpolate reciprocal deceleration with respect to v². The integral of
// v/a(v) over each speed interval matches the corresponding distance increment.
// Beyond the last measurement, hold its endpoint deceleration constant.
const bands = []
let start = 0,
  distance = 0,
  seconds = 0,
  inverse = 0.089
for (const [kmh, endDistance] of [
  [100, 33],
  [200, 124],
  [300, 270],
  [400, 520],
  [440, null],
]) {
  const end = kmh / 3.6,
    width = end ** 2 - start ** 2
  const next = endDistance == null ? inverse : (4 * (endDistance - distance)) / width - inverse
  const slope = (next - inverse) / width
  const intercept = inverse - slope * start ** 2
  const band = { end, start, distance, seconds, slope, intercept }
  bands.push(band)
  seconds = measure(end, band).seconds
  start = end
  distance = endDistance
  inverse = next
}
function measure(v, b) {
  const { start, intercept, slope } = b
  return {
    seconds: b.seconds + intercept * (v - start) + (slope / 3) * (v ** 3 - start ** 3),
    distance: b.distance + (intercept / 2) * (v ** 2 - start ** 2) + (slope / 4) * (v ** 4 - start ** 4),
  }
}
function stop(v) {
  return measure(v, bands.find((b) => v <= b.end) ?? bands.at(-1))
}
export class WheelBench {
  constructor(axle = 'front') {
    this.axle = axle
  }
  velocity = 0
  turns = 0
  braking = false
  pressure = 1
  elapsed = 0
  distance = 0
  finished = false
  initial = 0
  get speed() {
    return this.velocity * 3.6
  }
  get rpm() {
    return toRPM(this.speed, this.axle)
  }
  setSpeed(kmh) {
    this.velocity = Math.max(0, Math.min(maxSpeed, kmh)) / 3.6
    this.elapsed = this.distance = this.initial = 0
    this.braking = this.finished = false
  }
  toggle() {
    if (!this.velocity) return
    if (!this.braking) {
      this.initial = this.speed
      this.elapsed = this.distance = 0
    }
    this.braking = !this.braking
  }
  advance(dt) {
    if (!(dt > 0) || !this.velocity) return
    let meters = dt * this.velocity
    if (this.braking) {
      const pressure = Math.min(1, Math.max(0.1, this.pressure))
      const before = stop(this.velocity)
      const remaining = Math.max(0, before.seconds - dt * pressure)
      let low = 0,
        high = this.velocity
      if (remaining > 0) {
        for (let i = 0; i < 38; i++) {
          const mid = (low + high) / 2
          if (stop(mid).seconds < remaining) low = mid
          else high = mid
        }
      }
      this.velocity = remaining > 0 ? (low + high) / 2 : 0
      meters = (before.distance - stop(this.velocity).distance) / pressure
      this.elapsed += Math.min(dt, before.seconds / pressure)
      this.distance += meters
      if (!this.velocity) {
        this.finished = true
        this.braking = false
      }
    }
    this.turns = (this.turns + meters / (Math.PI * diameter(this.axle))) % 1
  }
}

// The same phase drives the physical axle at all refresh rates. Keep the
// exposure near a half-frame while bounding it on stalled or fast displays.
export const phaseAngle = (turns) => turns * 2 * Math.PI
export function exposureArc(rpm, dt = 1 / 60) {
  return phaseAngle(rpm / 60) * Math.min(1 / 55, Math.max(1 / 240, dt * 0.5))
}
