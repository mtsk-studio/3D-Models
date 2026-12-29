import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Vector3, Quaternion } from 'three'
import { groups, shipMotion, walkDeck } from '../src/resolute-motion.js'

// Read the real animation buffers and node hierarchy without asking Node to
// create a WebGL context or a browser Draco worker for the render meshes.
async function loadRig(bytes) {
  const end = 20 + bytes.readUInt32LE(12)
  const data = JSON.parse(bytes.subarray(20, end))
  data.meshes = []
  for (const node of data.nodes) delete node.mesh
  data.extensionsUsed = []
  data.extensionsRequired = []
  const json = Buffer.from(JSON.stringify(data))
  assert(json.length <= end - 20)
  bytes.fill(32, 20, end)
  json.copy(bytes, 20)
  return new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    '',
  )
}
for (const id of ['resolute', 'resolute-veteran'])
  test(id + ' preserves the helm, individual batteries, aircraft and interior tour', async (t) => {
    const row = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((r) => r.id === id)
    const bytes = await readFile(
      join(process.env.MODEL_ROOT || '../library', 'public/glb', id + '.glb'),
    ).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!bytes || createHash('sha256').update(bytes).digest('hex') !== row?.hash)
      return t.skip('Model replaced or removed')
    const { scene, animations } = await loadRig(bytes)
    const get = (name) => scene.getObjectByName(name)
    const rig = shipMotion(scene, animations, true)
    assert.equal(rig.joints.length, 153)
    assert.equal(animations.length, 12)
    assert.equal(rig.active.size, 0)
    const entries = [...rig.clips.values()].flatMap((c) => c.targets)
    assert.equal(entries.length, 153)
    assert.equal(rig.clips.size, 16)
    for (const [name, c] of rig.clips) {
      rig.reset()
      assert(c.targets.length > 0, name)
      rig.play(name)
      const before = rig.joints.map(({ node }) => [node.quaternion.clone(), node.position.clone()])
      const moved = new Set()
      for (let step = 0; step < 40; step++) {
        rig.advance(c.duration / 40)
        rig.joints.forEach(({ node }, i) => {
          if (
            node.quaternion.angleTo(before[i][0]) > 0.001 ||
            node.position.distanceTo(before[i][1]) > 0.001
          )
            moved.add(node)
        })
      }
      assert.equal(moved.size, c.targets.length, name)
    }
    rig.reset()
    rig.manual('helm', 32)
    assert(Math.abs(get('Ship_wheel').rotation.x - (146 * Math.PI) / 180) < 1e-6)
    assert(Math.abs(get('Rudder_P').rotation.y - (32 * Math.PI) / 180) < 1e-6)
    assert.equal(get('Rudder_P').rotation.y, get('Rudder_S').rotation.y)
    rig.manual('roll', 15)
    assert.equal(get('Aileron_P').rotation.z, -get('Aileron_S').rotation.z)
    rig.manual('crane', 100)
    assert.equal(get('Stern_crane').rotation.y, get('Stern_crane').userData.joint.upper)
    for (const g in groups) {
      rig.play('Traverse' + g)
      rig.advance(0.4)
      rig.manual('turn', 0, g)
      for (const j of rig.joints.filter((j) => j.role === groups[g].role))
        assert(
          j.node.quaternion.angleTo(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), j.rest)) <
            0.0001,
          j.node.name,
        )
      rig.manual('lift', 23, g)
      const joints = rig.joints.filter((j) => j.group === g && j.role === 'elevation')
      assert.equal(joints.length, rig.clips.get(groups[g].recoil).targets.length)
      for (const j of joints) assert(Math.abs(j.node.rotation.z - j.rest - j.upper) < 0.0001)
      rig.play(groups[g].recoil)
      rig.advance(2.1)
      assert(!rig.active.has(groups[g].recoil))
    }
    rig.play('Underway')
    rig.advance(0.21)
    const prop = get('Propeller_0').quaternion.clone()
    rig.state.paused = true
    rig.advance(0.11)
    assert(get('Propeller_0').quaternion.equals(prop))
    rig.state.paused = false
    rig.state.speed = -100
    rig.advance(0.21)
    assert(get('Propeller_0').quaternion.angleTo(new Quaternion()) < 0.001)
    const { rooms, obstacles } = get('Interiors').userData
    assert.equal(rooms.length, 12)
    assert.equal(obstacles.length, 146)
    for (const { x, s } of rooms) {
      const p = new Vector3(x, 3.78, s * 3.4)
      walkDeck(p, 0.08, 0, obstacles)
      assert(p.x > x)
    }
    const pt = new Vector3()
    walkDeck(pt, 8, 0, [[2, 0, 1, 1]])
    assert(pt.x > 0 && pt.x < 1.3)
  })
