import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { validateBytes } from 'gltf-validator'
import { restore, pack, read } from '../src/haven/pack.js'
import { measure } from '../src/metrics.js'
import { readModel } from './read-model.mjs'

const sha = (data) => createHash('sha256').update(data).digest('hex')
test('Haven exports four complete versions and standalone animated components', async (t) => {
  const meta = JSON.parse(await readFile('src/haven/versions.json', 'utf8'))
  const base = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb/haven.glb'),
  ).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!base || sha(base) !== meta.versions[1].hash) return t.skip('Model replaced or removed')
  const patch = await readFile('src/haven/conditions.bin')
  assert.equal(patch.length, meta.patchBytes)
  const raw = await restore(base, patch)
  const [combined] = read(raw)
  const roots = combined.scenes[0].nodes.map((i) => combined.nodes[i].extras)
  assert.equal(new Set(roots.map((r) => r.id)).size, roots.length)
  const fridge = roots.find((r) => r.label === 'Tall refrigerator')
  assert.deepEqual(
    meta.versions.map((v) => v.name),
    ['Clean', 'Occupied', 'Abandoned', 'Aftermath'],
  )
  for (const [index, v] of meta.versions.entries()) {
    const bytes = pack(raw, '', index)
    assert.equal(sha(bytes), v.hash)
    assert.equal(bytes.byteLength, v.bytes)
    const [model] = read(bytes.buffer)
    assert.equal(model.asset.extras.look, v.name)
    assert.equal(model.scenes[0].nodes.length, v.assets)
    assert.equal(model.animations.length, v.clips)
    const stats = measure(await readModel(bytes))
    assert.equal(stats.triangles, v.triangles)
    assert.equal(stats.vertices, v.vertices)
    const asset = pack(raw, fridge.id, index)
    const [piece] = read(asset.buffer)
    assert.equal(piece.scenes[0].nodes.length, 1)
    assert.equal(piece.nodes[piece.scenes[0].nodes[0]].extras.id, fridge.id)
    assert.equal(piece.animations.length, 2)
    for (const data of [bytes, asset]) {
      const { issues } = await validateBytes(data, { maxIssues: 10 })
      assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages[0]))
    }
  }
})
