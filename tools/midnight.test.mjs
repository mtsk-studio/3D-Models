import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { locomotiveMotion } from '../src/midnight-motion.js'
import { selectMeshes } from '../src/rig-taps.js'

test('Midnight Express keeps wheels, valve gear and steam synchronized across stops and reversals', async (t) => {
  const row = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((m) => m.rig === 'midnight')
  const data = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb/midnight-express.glb'),
  ).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!data || createHash('sha256').update(data).digest('hex') !== row?.hash)
    return t.skip('The locomotive was removed or replaced')
  const loader = new GLTFLoader()
  loader.register(() => ({ name: 'GeometryOnly', loadTexture: async () => null }))
  const { scene, animations, parser } = await loader.parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  )
  const node = (name) => scene.getObjectByName(name)
  const { bindings } = node('Midnight_Express').userData.controls
  const picked = selectMeshes(parser, bindings)
  assert.deepEqual([...new Set(picked.values())].sort(), ['drive', 'lights', 'steam', 'track'])
  const { state, advance, setSystem, seek, reset } = locomotiveMotion(scene, animations)
  assert(state.drive && state.track && state.steam && state.lights)
  const piston = node('Piston_Rod_R'),
    wheel = node('Driver_2'),
    tender = node('Tender_Axle_2'),
    vapour = node('Vapour_0')
  const start = piston.position.clone()
  advance(0.9)
  assert(Math.abs(wheel.rotation.z + Math.PI / 2) < 0.001)
  assert(Math.abs(tender.rotation.z) > 0.1)
  assert(start.distanceTo(piston.position) > 0.1)
  const paused = piston.position.clone(),
    steam = vapour.position.clone()
  setSystem('drive', false)
  advance(0.2)
  assert(paused.equals(piston.position))
  assert(!steam.equals(vapour.position))
  state.speed = 2
  state.direction = -1
  setSystem('drive', true)
  advance(0.45)
  assert(start.distanceTo(piston.position) < 0.0001)
  seek(0.25)
  assert(paused.distanceTo(piston.position) < 0.0001)
  for (const id of Object.keys(bindings)) setSystem(id, false)
  assert.equal(advance(0.1), false)
  assert.equal(node('Steam').scale.x, 0)
  assert.equal(node('Track').scale.x, 0)
  const pairs = node('Midnight_Express').userData.controls.swaps
  const byId = new Map([...parser.associations].map(([o, meta]) => [meta.nodes, o]))
  for (const [on, off] of pairs) {
    assert.equal(byId.get(on).scale.x, 0)
    assert.equal(byId.get(off).scale.x, 1)
  }
  reset()
  assert.equal(node('Track').scale.x, 1)
  assert.equal(node('Steam').scale.x, 1)
  for (const [on, off] of pairs) {
    assert.equal(byId.get(on).scale.x, 1)
    assert.equal(byId.get(off).scale.x, 0)
  }
  const reduced = locomotiveMotion(scene, animations, true)
  assert.equal(reduced.advance(0.3), false)
})
