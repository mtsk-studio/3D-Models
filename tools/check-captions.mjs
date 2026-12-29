// Optional workflow smoke test. Use real renders, no curated copy and an empty cache.
// The test directory and generated suggestions are never included in Pages.
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { createCaptioner } from './captions.mjs'
import { digest, inspect, metadata } from './catalog.mjs'

const rows = JSON.parse(await readFile('.gallery/catalog.json', 'utf8'))
const cache = await mkdtemp(join(tmpdir(), 'caption-check-'))
const captions = createCaptioner({ cache, enabled: true })
try {
  for (const item of rows.slice(0, 2)) {
    const bytes = await readFile('.gallery/public/glb/' + item.id + '.glb')
    const preview = await readFile('.gallery/public/previews/' + item.id + '.webp')
    const { json } = await inspect(bytes)
    const hash = digest(bytes)
    const raw = metadata({ id: item.id, path: item.filename }, json, hash)
    const sample = () => ({ ...raw, dimensions: item.dimensions, category: 'Other', description: '' })
    const row = sample()
    const source = await captions.apply(row, json, hash, preview)
    assert.equal(source, 'vision')
    console.log('Generated ' + item.id + ' — ' + row.category + ' · ' + row.description)
    const repeat = sample()
    assert.equal(await captions.apply(repeat, json, hash, preview), 'cached')
    assert.deepEqual(repeat, row)
  }
} finally {
  await captions.close()
  await rm(cache, { recursive: true, force: true })
}
