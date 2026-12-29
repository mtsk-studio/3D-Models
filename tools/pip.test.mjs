import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { pipMotion, motions, joints } from '../src/pip-motion.js'

test('PIP-01 gestures, walk contacts, antenna travel and manual pose survive a GLB reload', async (t) => {
  const row = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((m) => m.rig === 'pip')
  const data = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb/pip-01.glb'),
  ).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!data || createHash('sha256').update(data).digest('hex') !== row?.hash)
    return t.skip('PIP-01 was removed or replaced')
  const { scene, animations } = await new GLTFLoader().parseAsync(
    data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    '',
  )
  const { reset, state, advance } = pipMotion(scene, animations)
  const node = (name) => scene.getObjectByName(name)
  const position = (name) => node(name).getWorldPosition(new Vector3())
  assert.deepEqual(
    animations.map((clip) => clip.name),
    [...motions, 'Blink', 'Wink', 'Retract'],
  )
  const initial = position('Wrist_L')
  for (const motion of motions) {
    reset()
    state.motion = motion
    const feet = ['Ankle_L', 'Ankle_R']
    for (let i = 0; i <= 64; i++) {
      state.progress = i / 64
      advance(0)
      const footHeights = feet.map((name) => position(name).y)
      assert(Math.abs(Math.min(...footHeights) - 0.0492) < 0.0015, motion + ' needs one foot planted')
      if (motion === 'Wave' && i === 16) assert(position('Wrist_L').y > position('Shoulder_L').y + 0.04)
      if (motion === 'Walk' && i === 32) assert(Math.max(...footHeights) > 0.065)
      if (motion === 'Scan' && i === 16) assert(Math.abs(node('Head').rotation.y) > 0.6)
    }
  }
  reset()
  const eye = node('Eye_R')
  state.expression = { name: 'Wink', t: 0 }
  const height = position('Beacon').y
  state.extended = false
  advance(0.31)
  assert(eye.scale.y < 0.1)
  assert.equal(node('Eye_L').scale.y, 1)
  advance(1)
  assert(height - position('Beacon').y > 0.05)
  assert.equal(eye.scale.y, 1)
  assert(!advance(0.01))
  state.pose = Object.fromEntries(joints.map(([key, , , max]) => [key, max]))
  advance(0.1)
  const arm = position('Wrist_L')
  assert(arm.distanceTo(initial) > 0.09)
  advance(0.3)
  assert(arm.distanceTo(position('Wrist_L')) < 0.00001)
  reset()
  assert(!advance(0))
  assert(initial.distanceTo(position('Wrist_L')) < 0.00001)
  assert(Math.abs(height - position('Beacon').y) < 0.00001)
})
