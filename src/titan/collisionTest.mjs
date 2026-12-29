import { outdoor, fixture } from './Obstacles.mjs'
import { testYard, ready } from './Dynamics.mjs'
import assert from 'node:assert/strict'
await ready()
function test(label, geometry, direction, limit, raise = 0) {
  const sim = testYard(true)
  for (let item of geometry) sim.wall(...item)
  for (let i = 0; i < raise; i++) sim.step({ up: 1 })
  let hits = new Set()
  for (let i = 0; i < 560; i++) {
    let a = sim.step({ gas: direction })
    if (a.contact) hits.add(a.contact)
    assert(direction * a.x < limit, 'penetrated ' + label + ' ' + a.x)
  }
  console.log(label, [...hits], sim.state.x)
  assert(hits.size > 0)
  assert(Math.abs(sim.state.speed) < 0.08)
  for (let i = 0; i < 185; i++) sim.step({ gas: -direction })
  assert.equal(sim.state.contact, '')
  sim.dispose()
}
test('Yard tail', outdoor().bounds, -1, 2.41)
for (let [type, angle, cap] of [
  ['Pallet_rack', Math.PI / 2, 1.68],
  ['Container_20ft', Math.PI / 2, 0.91],
  ['Hand_truck', 0, 0.76],
  ['Safety_signs', Math.PI / 2, 2.21],
  ['Guardrail', Math.PI / 2, 2.33],
]) {
  let set = []
  fixture(set, type, type === 'Container_20ft' ? 4.65 : 3.67, 0, angle)
  test(type, set, 1, cap)
}
test('Raised tines', [[3.3, 2.81, 0, 0.16, 0.15, 1.5, 0, 'beam']], 1, 0.68, 650)
console.log('PASS contact, travel limits and recovery')
