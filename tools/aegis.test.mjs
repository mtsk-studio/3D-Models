import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { createRig, sides, joints } from '../src/aegis-motion.js'
import { pilotFormats } from '../src/aegis-pilot.js'

test('The sample pilot is self-contained and external pilot resources are refused', async () => {
  const sample = await readFile('src/crew.glb')
  assert.deepEqual(
    pilotFormats(sample.buffer.slice(sample.byteOffset, sample.byteOffset + sample.byteLength)),
    [],
  )
  assert.throws(() => pilotFormats(new ArrayBuffer(4)), /complete GLB/)
  for (const key of ['buffers', 'images']) {
    const json = Buffer.from(JSON.stringify({ [key]: [{ uri: 'https://example.org/data.bin' }] }))
    const bytes = Buffer.alloc(20 + json.length)
    for (const [index, value] of [0x46546c67, 2, bytes.length, json.length, 0x4e4f534a].entries())
      bytes.writeUInt32LE(value, index * 4)
    json.copy(bytes, 20)
    assert.throws(() => pilotFormats(bytes.buffer), /embedded/)
  }
})

const near = (a, b) => assert(Math.abs(a - b) < 0.001, a + ' should equal ' + b)

test('Aegis controls use the published rig and respect its joint limits', async (t) => {
  const featured = JSON.parse(await readFile('tools/featured.json', 'utf8')).find(
    (row) => row.rig === 'aegis',
  )
  const bytes = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb/aegis.glb'),
  ).catch((err) => {
    if (err.code !== 'ENOENT') throw err
  })
  // Uploads can replace or remove this asset. Only the curated file gets this rig.
  if (!bytes || createHash('sha256').update(bytes).digest('hex') !== featured?.hash)
    return t.skip('The curated Aegis is absent from this library')
  const loader = new GLTFLoader()
  loader.register(() => ({ name: 'GeometryOnly', loadTexture: async () => null }))
  const { scene, animations } = await loader.parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  )
  const rig = createRig(scene, animations)
  const { state, node, advance, reset } = rig
  assert.equal(animations.length, 13)
  assert.equal(node('Pilot_Seat').userData.eyeHeight, 0.715)
  assert(node('Pilot_View'))
  const main = node('Prop_Main'),
    port = node('Prop_Port'),
    starboard = node('Prop_Starboard')
  state.speed = 50
  advance(0.2)
  near(main.rotation.x, Math.PI / 5)
  near(port.rotation.x, (2 * Math.PI) / 5)
  near(starboard.rotation.x, (-2 * Math.PI) / 5)
  state.speed = -50
  advance(0.1)
  near(main.rotation.x, Math.PI / 10)
  state.enabled.delete('Main')
  advance(0.1)
  near(main.rotation.x, Math.PI / 10)
  near(port.rotation.x, 0)
  near(starboard.rotation.x, 0)
  reset()
  state.open = true
  advance(0.35)
  const halfway = node('Hatch').rotation.z
  assert(halfway < 0)
  state.open = false
  advance(0.02)
  assert(node('Hatch').rotation.z > halfway)
  advance(2)
  near(node('Hatch').rotation.z, 0)
  state.open = true
  advance(2)
  near(node('Hatch').rotation.z, node('Hatch').userData.min)
  for (const side of sides) {
    reset()
    const other = sides.find((s) => s !== side)
    for (const joint of joints) {
      const { min, max } = rig.limits(side, joint)
      rig.setJoint(side, joint, min - 1)
      near(rig.angle(side, joint), min)
      rig.setJoint(side, joint, max + 1)
      near(rig.angle(side, joint), max)
    }
    const { min, max } = rig.limits(side, 'JawUpper')
    state.arms[side].target = 1
    advance(1)
    near(rig.angle(side, 'JawUpper'), min)
    state.arms[side].target = 0
    advance(1)
    near(rig.angle(side, 'JawUpper'), max)
    rig.retrieve(side)
    advance(0.8)
    assert(state.arms[side].retrieve !== null)
    assert(Math.abs(rig.angle(side, 'Shoulder') - rig.limits(side, 'Shoulder').max) > 0.01)
    advance(5)
    assert.equal(state.arms[side].retrieve, null)
    near(rig.angle(other, 'Shoulder'), rig.limits(other, 'Shoulder').rest)
    assert.equal(advance(0.1), false)
  }
  reset()
  assert.equal(advance(0.1), false)
})
