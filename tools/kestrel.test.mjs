import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from './catalog.mjs'
import { kestrelPages } from './kestrel.mjs'

test('Kestrel exposes a separate model page and only the reviewed flight payload', async (t) => {
  const path = join(process.env.MODEL_ROOT || '../library', 'public/glb/kestrel.glb')
  const bytes = await readFile(path).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  const entry = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((m) => m.id === 'kestrel')
  if (!bytes || digest(bytes) !== entry?.hash) return t.skip('Kestrel removed or replaced')
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  const [model, flight] = kestrelPages(bytes, json)
  assert.equal(model.id, 'kestrel')
  assert.equal(flight.id, 'kestrel-flight')
  assert.ok(model.data.includes('window.inspection'))
  assert.ok(!model.data.includes('window.flight'))
  assert.ok(flight.data.includes('window.flight'))
  assert.ok(model.data.length < flight.data.length)
  assert.equal(json.animations.length, 21)
  assert.equal(Object.keys(json.asset.extras.kestrel.sounds).length, 10)
  flight.data[0] ^= 1
  assert.throws(() => kestrelPages(bytes, json), /Unreviewed Kestrel application/)
})
