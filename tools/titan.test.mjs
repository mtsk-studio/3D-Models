import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { validateBytes } from 'gltf-validator'
import { equipment, inflate, rebuild } from '../src/titan/unpack.js'
import { loaded } from '../src/titan/join.js'

const sha = (b) => createHash('sha256').update(new Uint8Array(b)).digest('hex')
test('TITAN GLB, equipment, assemblies, collision proxies and detail levels', async (t) => {
  const read = (f) => readFile('src/titan/' + f)
  const meta = JSON.parse(await read('files.json'))
  const file = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb/titan.glb'),
  ).catch((e) => {
    if (e.code !== 'ENOENT') throw e
  })
  if (!file || sha(file) !== meta.hash) return t.skip('TITAN file removed or replaced')
  const base = Uint8Array.from(file).buffer
  const props = equipment(base, await inflate(await read('equipment.bin')), meta.assets)
  assert.equal(Object.keys(props).length, 11)
  assert.equal(Object.keys(meta.downloads).length, 9)
  async function validate(key, b, expected) {
    assert.equal(sha(b), expected, key)
    const check = await validateBytes(new Uint8Array(b))
    assert.equal(check.issues.numErrors + check.issues.numWarnings, 0, key)
    return check.info
  }
  assert.equal((await validate('titan', base, meta.hash)).animationCount, 17)
  for (let [key, buf] of Object.entries(props)) await validate(key, buf, meta.assets[key].hash)
  for (let [key, spec] of Object.entries(meta.downloads)) {
    const restored = rebuild(await inflate(await read(key + '.bin')), spec, base, props)
    await validate(key, restored, spec.hash)
    const cargo = key.slice(6)
    if (props[cargo]) assert.equal(sha(loaded(base, props[cargo])), spec.hash, key)
  }
})
