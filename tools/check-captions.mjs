// Optional workflow smoke test. Reimport actual uploads with no curated copy and an empty cache.
// The test directory and generated suggestions are never included in Pages.
import { mkdtemp, readFile, rm, mkdir, copyFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { generate } from './gallery.mjs'

const rows = JSON.parse(await readFile('.gallery/catalog.json', 'utf8'))
const temp = await mkdtemp(join(tmpdir(), 'caption-check-'))
const root = join(temp, 'library')
const input = join(root, 'public', 'glb')
const run = () =>
  generate({
    root,
    out: join(temp, 'output'),
    cache: join(temp, 'cache'),
    vision: true,
    editorial: [],
    summary: null,
  })
try {
  await mkdir(input, { recursive: true })
  const source = (item) => '.gallery/public/glb/' + item.id + '.glb'
  for (const item of rows.slice(0, 2)) {
    await copyFile(source(item), join(input, item.filename))
  }
  const chair = rows.find((item) => item.id === 'lounge-chair')
  if (chair) await copyFile(source(chair), join(input, 'Asset-007.glb'))
  const initial = await run()
  assert.equal(initial.rejected.length, 0)
  assert.ok(initial.rows.length > 0)
  assert.ok(initial.report.some((entry) => entry.caption === 'vision'))
  // Check the subject as well as schema compliance on the known reference uploads.
  const checks = {
    cb31469af3a318ec: ['Architecture', /ramen|shop|stall|restaurant|counter|storefront|building/i],
    bd04c323ab86df6f: ['Aviation', /jet|airplane|plane|aircraft|airliner/i],
    da22cdb681547229: ['Furniture', /chair|seat|sofa/i],
  }
  for (const row of initial.rows) {
    const check = checks[row.version]
    if (!check) continue
    assert.equal(row.category, check[0])
    assert.match(row.description, check[1])
  }
  for (const entry of initial.report) assert.ok(['vision', 'provided'].includes(entry.caption))
  const repeat = await run()
  assert.deepEqual(repeat.rows, initial.rows)
  assert.ok(repeat.report.every((entry) => entry.caption === 'cached' || entry.caption === 'provided'))
} finally {
  await rm(temp, { recursive: true, force: true })
}
