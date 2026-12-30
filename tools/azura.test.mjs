import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { digest } from './catalog.mjs'

test('Port Azura pairs the interactive city with the complete default island', async (t) => {
  const id = 'port-azura'
  const entry = JSON.parse(await readFile('tools/featured.json', 'utf8')).find((row) => row.id === id)
  assert.equal(entry.rig, id)
  const bytes = await readFile(
    join(process.env.MODEL_ROOT || '../library', 'public/glb', id + '.glb'),
  ).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (!bytes || digest(bytes) !== entry.hash) return t.skip('The original Port Azura island is absent')
  const model = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  const settings = model.scenes[model.scene ?? 0].extras.sourceSettings
  assert.equal(settings.seed, 1527)
  assert.equal(settings.size, 4)
  assert.ok(settings.interiors && settings.tower)
  const houses = model.nodes.filter((n) => n.extras?.role === 'Building')
  assert.equal(houses.length, 14)
  assert.equal(new Set(houses.map((n) => n.extras.j + '.' + n.extras.lane)).size, 14)
  assert.equal(model.nodes.filter((n) => n.name === 'Undavell • static sea').length, 1)
  assert.ok(model.images.every((i) => Number.isInteger(i.bufferView)))
  const html = await readFile('public/interactive/' + id + '.html', 'utf8')
  for (const name of [
    'exitGallery',
    'scale',
    'shape',
    'seed',
    'style',
    'density',
    'flora',
    'berths',
    'tower',
    'interiors',
    'form',
    'remodel',
    'quickApply',
    'draftBadge',
    'discard',
    'saveState',
    'resetCity',
    'oceanState',
    'cancelOcean',
    'glide',
    'sensitivity',
    'walk',
    'save',
    'scope',
    'format',
    'download',
    'part',
    'saveLayout',
    'openLayout',
  ])
    assert.ok(html.includes('id="' + name + '"'), name)
  assert.match(html, /port-azura:/)
})
