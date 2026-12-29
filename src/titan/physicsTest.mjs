import { ready, testYard } from './Dynamics.mjs'
import assert from 'node:assert/strict'
await ready()
let sim = testYard()
function step(n, input = {}) {
  for (let i = 0; i < n; i++) sim.step(input)
  let a = sim.state,
    p = sim.loads[0].b.translation()
  console.log(
    'truck',
    ...[a.x, a.z, a.yaw, a.speed, a.height, a.tilt, a.load].map((v) => v.toFixed(3)),
    'cargo',
    ...[p.x, p.y, p.z].map((v) => v.toFixed(3)),
  )
  assert(Number.isFinite(a.x))
}
function until(n, input, fn) {
  for (let i = 0; i < n; i++) {
    sim.step(input)
    if (fn(sim.state)) return
  }
  throw Error('target missed ' + JSON.stringify(sim.state))
}
const brake = { brake: 1 }
step(30)
until(1200, { gas: 1, creep: true }, (a) => a.x > 2.16)
step(50, brake)
assert(sim.state.x < 2.25 && Math.abs(sim.state.speed) < 0.01)
step(100, { up: 1 })
step(60)
assert.equal(sim.state.load, 235)
step(55, { roll: 1 })
step(30)
assert(sim.state.tilt > 3)
until(1400, { gas: 1, creep: true }, (a) => a.x >= 5.94)
step(70, brake)
step(55, { roll: -1 })
step(190, { up: -1 })
assert.equal(sim.state.load, 0)
step(400, { gas: -1, creep: true })
step(50, brake)
let p = sim.loads[0].b.translation()
assert(Math.hypot(p.x - 8.13, p.z) < 0.46 && p.y < 0.015 && sim.state.x < 4.57)
console.log('PASS delivery loop')
sim.dispose()
sim = testYard()
step(160, { gas: 1, wheel: 1 })
assert(sim.state.z - 2.1 * Math.sin(sim.state.yaw) > 0.45 && sim.state.yaw < -0.31)
step(120, brake)
assert(Math.abs(sim.state.speed) < 0.01)
step(150, { gas: -1 })
assert(sim.state.speed < 0)
sim.dispose()
sim = testYard()
sim.wall(3.33, 1.3, 0, 0.25, 2.6, 6)
step(440, { gas: 1 })
assert(sim.state.x < 0.67 && Math.abs(sim.state.speed) < 0.03)
step(290, { gas: -1 })
assert(sim.state.x < 0)
console.log('PASS braking, turn, reverse, wall impact & recovery')
sim.dispose()
