import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { digest, inspect } from '../tools/catalog.mjs'
import { readModel } from '../tools/read-model.mjs'
import { Box3, Vector3 } from 'three'
test('Last Orbit export matches the interactive catalog, scale, gimbals and motion clips', async () => {
  const bytes = await readFile(
    resolve(process.env.MODEL_ROOT || '../library', 'public/glb/last-orbit.glb'),
  )
  const { warnings, json } = await inspect(bytes)
  const catalog = JSON.parse(await readFile('tools/featured.json', 'utf8'))
  const item = catalog.find((x) => x.id === 'last-orbit')
  assert.equal(item.hash, digest(bytes))
  assert.equal(item.rig, item.id)
  assert.equal(warnings, 0)
  assert.equal(json.images.length, 9)
  const mapped = ['Black leather', 'Meteorite', 'Antique gold'].map((n) =>
    json.materials.find((m) => m.name === n),
  )
  for (const mat of mapped) {
    assert.ok(mat.normalTexture && mat.pbrMetallicRoughness.metallicRoughnessTexture)
  }
  assert.equal(new Set(mapped.map((m) => m.normalTexture.index)).size, 3)
  const files = json.asset.extras.lastOrbit.files
  assert.equal(files.length, 5)
  for (const slot of files) {
    const view = json.bufferViews[slot.bufferView]
    const start = 28 + bytes.readUInt32LE(12) + view.byteOffset
    const original = await readFile(
      slot.mimeType === 'text/html' ? 'public/interactive/last-orbit.html' : 'last-orbit/' + slot.name,
    )
    assert.equal(digest(bytes.subarray(start, start + view.byteLength)), digest(original))
  }
  const scene = await readModel(bytes)
  const dims = new Box3().setFromObject(scene, true).getSize(new Vector3())
  assert.ok(dims.x > 1.7 && dims.x < 1.73 && dims.y > 0.38 && dims.z > 0.1)
  for (const node of [
    'Blade',
    'Black_sun',
    'Orbit_1',
    'Orbit_2',
    'Orbit_3',
    'Leather_grip',
    'Lunar_pommel',
    'Meridian',
  ])
    assert.ok(scene.getObjectByName(node), node)
  assert.deepEqual(
    json.animations.map((x) => x.name),
    ['Dormant', 'Awakened', 'Eclipse', 'Supernova'],
  )
  for (const animation of json.animations) {
    assert.equal(animation.channels.filter((x) => x.target.path === 'rotation').length, 3)
    assert.equal(animation.channels.filter((x) => x.target.path === 'scale').length, 13)
  }
})

test('Discharge stays under the instancing budget and tapers off to isolated shocks', async () => {
  const { lightning } = await import('./lightning.js')
  const arcs = lightning()
  const g = arcs.mesh.geometry
  const capacity = g.attributes.energy.count
  let peak = 0,
    tail = 0
  for (let i = 21; i < 420; i++) {
    arcs.update(true, i / 60, 1, 1280, 720)
    const n = g.instanceCount
    assert.ok(n < capacity)
    if (i < 144) peak = Math.max(peak, n)
    else tail = Math.max(tail, n)
  }
  assert.ok(peak > 4000 && tail > 10 && tail < peak * 0.08)
  arcs.update(false, 1.54, 1, 1280, 720)
  assert.equal(arcs.mesh.visible, false)
  assert.equal(arcs.contact.z, 0)
})
