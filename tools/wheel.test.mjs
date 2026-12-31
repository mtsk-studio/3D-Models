import test from 'node:test'
import assert from 'node:assert/strict'
import {
  WheelBench,
  phaseAngle,
  exposureArc,
  maxSpeed,
  toRPM,
  circumference,
} from '../src/wheel/dynamics.js'
function run(kmh, pressure = 1, fps = 60) {
  const w = new WheelBench()
  w.setSpeed(kmh)
  w.pressure = pressure
  w.toggle()
  let previous = w.speed
  for (let i = 0; i < 50000 && !w.finished; i++) {
    w.advance(1 / fps)
    assert(w.speed >= 0 && w.speed < previous)
    previous = w.speed
  }
  assert.equal(w.rpm, 0)
  assert(w.finished && !w.braking)
  return w
}
test('Nominal front tire circumference, revs and speed cap', () => {
  const w = new WheelBench()
  assert(Math.abs(circumference - 0.679 * Math.PI) < 1e-10)
  w.setSpeed(500)
  assert.equal(w.speed, maxSpeed)
  assert.equal(Math.round(w.rpm), 3438)
  w.advance((60 / toRPM(maxSpeed)) * 0.25)
  assert(Math.abs(w.turns - 0.25) < 1e-9)
})
test('Full stops reproduce published distances at low and high frame rates', () => {
  for (const [kmh, d] of [
    [100, 33],
    [200, 124],
    [300, 270],
    [400, 520],
  ]) {
    for (const fps of [3, 30, 120]) {
      const w = run(kmh, 1, fps)
      assert(Math.abs(w.distance - d) < 0.0001)
      assert(Math.abs(w.turns - ((d / circumference) % 1)) < 0.0001)
    }
  }
})
test('Brake input varies stopping time and distance, with release and reapplication', () => {
  const full = run(440),
    half = run(440, 0.5, 13)
  assert(Math.abs(full.elapsed * 2 - half.elapsed) < 0.0001)
  assert(Math.abs(full.distance * 2 - half.distance) < 0.0001)
  const w = new WheelBench()
  w.setSpeed(403)
  w.toggle()
  w.advance(0.7)
  w.toggle()
  const v = w.speed
  w.advance(2)
  assert.equal(w.speed, v)
  w.toggle()
  w.advance(200)
  assert(w.finished && w.elapsed < 20 && w.rpm === 0)
  w.setSpeed(100)
  assert(!w.finished && !w.braking)
})

test('Each axle advances by its own circumference at the same road speed', () => {
  const front = new WheelBench(),
    rear = new WheelBench('rear')
  for (const wheel of [front, rear]) wheel.setSpeed(440)
  assert.equal(Math.round(front.rpm), 3438)
  assert.equal(Math.round(rear.rpm), 3284)
  for (const [wheel, d] of [
    [front, 0.679],
    [rear, 0.7109],
  ]) {
    wheel.advance(0.5)
    assert(Math.abs(wheel.turns - ((((440 / 3.6) * 0.5) / (Math.PI * d)) % 1)) < 1e-8)
    wheel.setSpeed(400)
    wheel.toggle()
    wheel.advance(20)
    assert(Math.abs(wheel.distance - 520) < 0.001)
  }
})

test('Axle phase uses elapsed travel at steady speed, through dropped frames and during a stop', () => {
  for (const [axle, d] of [
    ['front', 0.679],
    ['rear', 0.7109],
  ]) {
    for (const fps of [24, 30, 60, 90, 120, 144]) {
      const wheel = new WheelBench(axle)
      for (const speed of [1, 43, 110, 220, 330, 440]) {
        wheel.turns = 0
        wheel.setSpeed(speed)
        let elapsed = 0
        for (let n = 0; n < fps * 2; n++) {
          const dt = (n % 19 === 0 ? 3 : n % 2 === 0 ? 0.86 : 1.14) / fps
          wheel.advance(dt)
          elapsed += dt
          const angle = phaseAngle(wheel.turns)
          const expected = (2 * elapsed * speed) / 3.6 / d
          assert(Math.abs(Math.sin(angle) - Math.sin(expected)) < 1e-9)
          assert(Math.abs(Math.cos(angle) - Math.cos(expected)) < 1e-9)
        }
        const start = phaseAngle(wheel.turns)
        wheel.toggle()
        while (wheel.braking) {
          wheel.advance(1 / fps)
          const angle = phaseAngle(wheel.turns),
            expected = start + (2 * wheel.distance) / d
          assert(Math.abs(Math.cos(angle) - Math.cos(expected)) < 1e-8)
        }
        assert.equal(exposureArc(wheel.rpm, 1 / fps), 0)
      }
    }
    const rpm = toRPM(440, axle)
    assert(Math.abs(exposureArc(rpm, 1 / 60) - phaseAngle(rpm / 60 / 120)) < 1e-9)
  }
})
