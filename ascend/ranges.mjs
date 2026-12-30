import { elevator, layout, pitch } from './controller.mjs'
import assert from 'node:assert/strict'
for (const invalid of [
  [51, 1],
  [2, 11],
  [-1, 1],
  [1, -1],
  [0, 0],
  [0.5, 1],
  [2, NaN],
])
  assert.throws(() => layout(...invalid))
assert.deepEqual(layout().levels, ['B', 'G', '1', '2', '3', '4'])
for (let upper = 0; upper <= 50; upper++)
  for (let basement = 0; basement <= 10; basement++) {
    if (!upper && !basement) continue
    const { levels, ground, n } = layout(upper, basement)
    assert.equal(n, upper + basement + 1)
    assert.equal(levels[ground], 'G')
    assert.equal(new Set(levels).size, n)
    let sim = elevator(n, undefined, basement)
    assert.equal(sim.s.y, basement * pitch)
    assert(!sim.call(n - 1, 1) && !sim.call(0, -1))
    assert(sim.call(upper ? n - 1 : 0))
  }
for (const [upper, ground] of [
  [50, 10],
  [50, 0],
  [0, 10],
  [1, 0],
  [0, 1],
  [4, 1],
  [15, 3],
]) {
  const { n } = layout(upper, ground)
  const lift = elevator(n, undefined, ground)
  for (const i of [n - 1, 0, ground]) {
    lift.call(i)
    let reached = false
    for (let j = 0; j < 1700; j++) {
      const s = lift.tick(0.1)
      if (s.y !== s.floor * pitch) assert(s.locks && s.door === 0)
      if (s.phase === 'Open' && s.floor === i) {
        reached = true
        break
      }
    }
    assert(reached, 'Missing stop ' + i)
  }
}
console.log('PASS all 560 valid layouts, invalid inputs, end stops and return to G')
