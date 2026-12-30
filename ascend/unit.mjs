import assert from 'node:assert/strict'
import { elevator, profile, pitch, maxSpeed, acceleration, jerk } from './controller.mjs'
function test(n = 6) {
  const log = [],
    events = []
  const ctl = elevator(n, (e, s) => {
    if (e === 'Chime') log.push(s.floor)
    events.push(e)
  })
  const { s } = ctl
  function go(time, p = () => false) {
    for (let i = 0; i < time * 120; i++) {
      if (p(s)) return true
      const { v, a, y, door, doorV } = s
      ctl.tick(1 / 120)
      assert(s.y >= 0 && s.y <= (n - 1) * pitch && s.door >= 0 && s.door <= 1)
      assert(Math.abs(s.v) <= maxSpeed + 1e-7 && Math.abs(s.a) <= acceleration + 1e-7)
      assert(Math.abs(s.a - a) * 120 <= jerk + 1e-6, 'jerk')
      assert(Math.abs(s.y - y) * 120 <= maxSpeed + 1e-7)
      assert(Math.abs(s.door - door) * 120 <= 0.741)
      if (s.door > 0) {
        assert(s.brake && !s.locks)
        assert(Math.abs(s.y - s.floor * pitch) < 1e-6)
        assert.equal(s.v, 0)
      }
      if (s.v) {
        assert(!s.brake && s.locks && s.door === 0)
        assert(s.load <= 1000)
      }
      const { counterY } = ctl.telemetry()
      assert(Math.abs(counterY + s.y - (n - 1) * pitch - 0.12) < 1e-6)
    }
    return false
  }
  return { ...ctl, log, events, go }
}
for (let n of [4, 6, 8]) {
  let c = test(n)
  c.call(n - 1)
  c.call(0)
  c.call(2)
  c.call(n - 2)
  c.go(135)
  assert(!c.s.queue.some(Boolean))
  assert.equal(c.s.phase, 'Closed')
  console.log('queued', n, c.log)
}
{
  const c = test()
  c.call(5)
  c.press('close')
  c.go(8, (s) => s.y > 4)
  c.call(3)
  c.call(4, -1)
  c.go(66)
  assert.deepEqual(c.log, [3, 5, 4])
  console.log('PASS pickup with opposite hall call')
}
{
  const c = test()
  c.call(5)
  c.go(14, (s) => s.y > 6.57)
  c.call(2)
  c.go(55)
  assert.deepEqual(c.log, [5, 2])
  console.log('PASS braking commitment')
}
{
  const c = test()
  c.call(5)
  c.press('close')
  c.go(2, (s) => s.door < 0.6)
  c.s.beam = true
  c.go(6)
  assert.equal(c.s.door, 1)
  assert(c.events.includes('Obstruction'))
  c.s.beam = false
  c.setLoad(1175)
  assert(!c.press('close'))
  c.go(20)
  assert.equal(c.s.y, pitch)
  c.setLoad(1000)
  c.go(9)
  assert(!c.press('open'))
  assert(!c.setLoad(1025))
  c.go(9)
  assert.equal(c.s.y, pitch * 5)
  console.log('PASS obstruction, overload, lockout, recovery')
}
let seed = 123
for (let j = 0; j < 50; j++) {
  const r = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const c = test(8)
  for (let k = 0; k < 72; k++) {
    c.call(Math.floor(r() * 8), [1, -1, 0, 0][Math.floor(r() * 4)])
    if (r() < 0.16) c.press('open')
    if (r() < 0.3) c.press('close')
    c.go(r() * 6)
  }
  c.go(300)
  assert(!c.s.queue.some(Boolean), JSON.stringify(c.s))
}
console.log('PASS 3600 randomized calls with continuous invariants')
