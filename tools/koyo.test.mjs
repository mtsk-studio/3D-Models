import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { shrineMotion } from '../src/koyo-motion.js'

test('Kōyō combines doors, lanterns, maple petals and the timed bell strike', async (t) => {
  const row = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((m) => m.rig === 'koyo')
  const data = await readFile(join(process.env.MODEL_ROOT || '../library', 'public/glb/koyo.glb')).catch(
    (e) => {
      if (e.code !== 'ENOENT') throw e
    },
  )
  if (!data || createHash('sha256').update(data).digest('hex') !== row?.hash)
    return t.skip('The shrine was removed or replaced')
  const loader = new GLTFLoader()
  loader.register(() => ({ name: 'GeometryOnly', loadTexture: async () => null }))
  const { scene, animations, parser } = await loader.parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  )
  const { state, advance, toggle, reset } = shrineMotion(scene, animations)
  const node = (name) => scene.getObjectByName(name)
  const { ringAudio, bindings } = node('Koyo').userData.controls
  assert.equal(animations.length, 7)
  for (const binding of Object.values(bindings))
    for (const index of binding.nodes)
      assert(parser.json.nodes[index].extensions.KHR_node_selectability.selectable)
  const mp3 = await parser.getDependency('bufferView', ringAudio.bufferView)
  assert.equal(Buffer.from(mp3).toString('ascii', 0, 3), 'ID3')
  const door = node('Door_West'),
    closed = door.position.x
  toggle('doors', true)
  toggle('lights', false)
  toggle('petals', true)
  state.bell = ringAudio.impactSeconds
  const petal = node('Petal_01').position.clone()
  advance(0.6)
  assert(door.position.x < closed)
  assert(node('Bell_Clapper').quaternion.angleTo(node('Koyo').quaternion) > 0.05)
  assert(node('Petal_01').position.distanceTo(petal) > 0.01)
  assert.equal(node('Maple_Petals').scale.x, 1)
  assert(node('Porch_Point').position.y < 0)
  advance(1)
  assert(door.position.x < -1)
  toggle('doors', false)
  toggle('lights', true)
  toggle('petals', false)
  advance(2)
  assert.equal(door.position.x, closed)
  assert(node('Porch_Point').position.y > 0)
  assert.equal(node('Maple_Petals').scale.x, 0)
  reset()
  assert.equal(advance(0.1), false)
})
