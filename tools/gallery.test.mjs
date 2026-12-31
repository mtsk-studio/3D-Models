import { binary } from './binary.mjs'
import { BoxGeometry, Mesh, MeshStandardMaterial } from 'three'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { mkdtemp, mkdir, readFile, writeFile, unlink, readdir, rm, rename } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { generate } from './gallery.mjs'
import { discover, metadata, inspect, verifyGeometry } from './catalog.mjs'
import { restoreModel } from '../src/download.js'
import { gzipSync } from 'node:zlib'
import { readTransfer, transferLabel, fetchModel, transferSize } from '../src/download.js'
import { trackLoading } from '../src/loading.js'
import { createCaptioner } from './captions.mjs'

test('A preview fills only missing fields, reuses good copy and reanalyzes changed bytes', async (t) => {
  const cache = await mkdtemp(join(tmpdir(), 'gallery-copy-'))
  t.after(() => rm(cache, { recursive: true, force: true }))
  const preview = Buffer.from('rendered preview')
  const scene = { nodes: [{ name: 'Mesh.001' }, { name: 'Cabinet door' }], materials: [{ name: 'Oak' }] }
  const blank = () => ({
    id: 'test',
    name: 'Asset 09',
    category: 'Other',
    description: '',
    dimensions: [700, 800, 400],
  })
  let calls = 0,
    starts = 0
  const captioner = createCaptioner({
    cache,
    enabled: true,
    start: async (categories) => {
      starts++
      assert.ok(categories.includes('Furniture'))
      return {
        suggest: async (image, hints) => {
          calls++
          assert.equal(image, preview)
          assert.deepEqual(hints.parts, ['Cabinet door'])
          assert.equal(hints.title, 'Asset 09')
          return {
            category: 'Furniture',
            description: 'A low cabinet with a pair of oak doors and recessed handles.',
          }
        },
        close: async () => {},
      }
    },
  })
  const curated = { ...blank(), category: 'Interiors', description: 'Hand-written description.' }
  assert.equal(await captioner.apply(curated, scene, 'first', preview), 'provided')
  assert.equal(starts, 0)
  const generated = blank()
  assert.equal(await captioner.apply(generated, scene, 'first', preview), 'vision')
  assert.equal(generated.category, 'Furniture')
  assert.match(generated.description, /oak doors/)
  const partial = { ...blank(), description: 'Custom text.' }
  assert.equal(await captioner.apply(partial, scene, 'first', preview), 'cached')
  assert.equal(partial.description, 'Custom text.')
  assert.equal(partial.category, 'Furniture')
  const revision = { ...blank(), category: 'Living Room' }
  assert.equal(await captioner.apply(revision, scene, 'replacement', preview), 'vision')
  assert.equal(revision.category, 'Living Room')
  assert.equal(calls, 2)
  assert.equal(starts, 1)
  await captioner.close()
})

test('Missing or invalid vision results are not cached and never block a valid model', async (t) => {
  const cache = await mkdtemp(join(tmpdir(), 'gallery-fallback-'))
  t.after(() => rm(cache, { recursive: true, force: true }))
  for (const suggest of [
    async () => {
      throw Error('offline')
    },
    async () => ({ category: 'All models', description: 'Invalid category.' }),
    async () => ({
      category: 'Aviation',
      description: 'A red bicycle with a curved frame and cream tires.',
    }),
    async () => ({
      category: 'Aviation',
      description: 'See <script> or visit https://example.org for more information.',
    }),
  ]) {
    const captions = createCaptioner({
      cache,
      enabled: true,
      start: async () => ({ suggest, close: async () => {} }),
    })
    const row = {
      id: 'aircraft',
      name: 'Coastal Survey Jet',
      category: 'Other',
      dimensions: [13000, 4000, 14000],
    }
    const source = await captions.apply(
      row,
      { nodes: [{ name: 'Fuselage' }, { name: 'Engine' }] },
      'same',
      Buffer.alloc(1),
    )
    assert.equal(source, 'fallback')
    assert.equal(row.category, 'Aviation')
    assert.match(row.description, /a fuselage and an engine/)
    assert.doesNotMatch(row.description, /https|script/i)
    assert.deepEqual(await readdir(cache), [])
    await captions.close()
  }
})

test('GLB progress follows decoded bytes, validates size and never rounds up to 100%', async () => {
  const body = new ReadableStream({
    start(controller) {
      for (const bytes of [[1, 2], [3], [4, 5]]) controller.enqueue(new Uint8Array(bytes))
      controller.close()
    },
  })
  const response = new Response(body, { headers: { 'Content-Length': '3', 'Content-Encoding': 'gzip' } })
  const seen = []
  const result = await readTransfer(response, 5, (v) => seen.push(v))
  assert.deepEqual(seen, [2, 3, 5])
  assert.deepEqual([...new Uint8Array(result)], [1, 2, 3, 4, 5])
  assert.equal(transferLabel(7713347, 7713348).percent, '99%')
  assert.deepEqual(transferLabel(3856674, 7713348), { amount: '3.86 MB / 7.71 MB', percent: '50%' })
  assert.equal(transferLabel(7713348, 7713348).percent, '100%')
  for (const total of [1, 3]) {
    await assert.rejects(
      readTransfer(new Response('12'), total, () => {}),
      /published size/,
    )
  }
  await assert.rejects(
    readTransfer(new Response(null, { status: 404 }), 1, () => {}),
    /404/,
  )
})

test('Loading follows real transfers and setup stages, stops on navigation and reserves 100% for ready', async () => {
  const controller = new AbortController()
  const updates = []
  const tracker = trackLoading(controller.signal, (step) => updates.push(step))
  tracker.bytes(0, 2000000)
  assert.equal(updates.length, 1)
  assert.equal(updates[0].value, null)
  tracker.bytes(1, 2000000)
  tracker.bytes(1000000, 2000000)
  assert.equal(updates.at(-1).amount, '1.00 MB / 2.00 MB')
  tracker.bytes(2000000, 2000000)
  tracker.stage(90, 'Building scene…')
  tracker.stage(20, 'Late event')
  assert.deepEqual(
    updates.map(({ value }) => value),
    [null, 1, 42, 85, 90],
  )
  controller.abort()
  tracker.stage(96, 'Starting controls…')
  assert.equal(updates.at(-1).value, 90)
})

test('Interactive HTML progress uses the decoded viewer size, including buffered responses', async () => {
  const updates = []
  const tracker = trackLoading(new AbortController().signal, (step) => updates.push(step))
  const html = new TextEncoder().encode('<p>Loading…</p>')
  await readTransfer(
    { ok: true, arrayBuffer: async () => html.buffer },
    html.byteLength,
    (n) => tracker.bytes(n, html.byteLength),
    'viewer',
  )
  assert.equal(updates.at(-1).value, 85)
  await assert.rejects(
    readTransfer(new Response(html), html.byteLength + 1, () => {}, 'viewer'),
    /viewer does not match/,
  )
})

test('GLB counts include instances in the active scene and skip unused meshes', () => {
  const file = {
    scene: 1,
    scenes: [{ nodes: [3] }, { nodes: [0] }],
    nodes: [{ children: [1, 2] }, { mesh: 0 }, { mesh: 0 }, { mesh: 1 }],
    meshes: [
      { primitives: [{ attributes: { POSITION: 0 }, indices: 1 }, { attributes: { POSITION: 2 } }] },
      { primitives: [{ attributes: { POSITION: 0 } }] },
    ],
    accessors: [{ count: 4 }, { count: 6 }, { count: 3 }],
  }
  verifyGeometry(file, { vertices: 14, triangles: 6 })
  assert.throws(() => verifyGeometry(file, { vertices: 7, triangles: 3 }), /disagree/)
})

test('Moving existing GLBs preserves viewer links, curated metadata and newest-first order', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'model-move-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd: root, windowsHide: true })
  function commit(day) {
    git('add', '.')
    execFileSync(
      'git',
      [
        '-c',
        'user.name=Test',
        '-c',
        'user.email=test@example.org',
        'commit',
        '--no-gpg-sign',
        '-qm',
        'Update library',
      ],
      {
        cwd: root,
        windowsHide: true,
        env: { ...process.env, GIT_COMMITTER_DATE: '2025-01-0' + day + 'T00:00:00Z' },
      },
    )
  }
  git('init', '-q')
  const editorial = [{ id: 'pocket-terminal', name: 'Retro Computer' }]
  const folder = join(root, 'public', 'glb')
  const original = join(root, 'pocket-terminal.glb')
  await writeFile(original, 'first model')
  commit(1)
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, 'New Jet.glb'), 'second model')
  commit(2)
  const before = await discover(root, editorial)
  editorial.push({ id: before[0].id, name: 'New Jet', description: 'A twin-engine aircraft.' })
  await rename(original, join(folder, 'pocket-terminal.glb'))
  commit(3)
  const after = await discover(root, editorial)
  assert.deepEqual(
    after.map(({ id, updated }) => [id, updated]),
    before.map(({ id, updated }) => [id, updated]),
  )
  assert.match(after[0].id, /^new-jet-/)
  assert.equal(after[0].curated.description, 'A twin-engine aircraft.')
  assert.equal(after[1].id, 'pocket-terminal')
  assert.equal(after[1].curated.name, 'Retro Computer')
  await writeFile(original, 'namesake')
  const namesakes = await discover(root, editorial)
  assert.equal(new Set(namesakes.map((m) => m.id)).size, 3)
  assert.equal(namesakes.find((m) => m.id === 'pocket-terminal').path, 'public/glb/pocket-terminal.glb')
})

function withMetadata(input, update) {
  const end = 20 + input.readUInt32LE(12)
  const json = JSON.parse(input.toString('utf8', 20, end))
  update(json)
  const content = Buffer.from(JSON.stringify(json))
  const body = Buffer.concat([content, Buffer.alloc((4 - (content.length % 4)) % 4, 32)])
  const result = Buffer.concat([input.subarray(0, 20), body, input.subarray(end)])
  result.writeUInt32LE(result.length, 8)
  result.writeUInt32LE(body.length, 12)
  return result
}
test(
  'Root uploads, duplicate names, embedded metadata, caching, edits and deletions',
  { timeout: 180000 },
  async (t) => {
    const temp = await mkdtemp(join(tmpdir(), 'model-gallery-'))
    t.after(async () => {
      if (
        resolve(temp).startsWith(
          resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/') + 'model-gallery-',
        )
      )
        await rm(temp, { recursive: true, force: true })
    })
    const root = join(temp, 'input'),
      out = join(temp, 'output')
    const build = () => generate({ root, out, cache: join(temp, 'cache'), editorial: [], summary: null })
    await mkdir(join(root, 'Living Room'), { recursive: true })
    const first = join(root, 'Reading Light.GLB')
    const second = join(root, 'Living Room', 'Reading Light.glb')
    const broken = join(root, 'invalid.glb')
    const lamp = await binary(
      new Mesh(new BoxGeometry(0.3, 0.24, 0.2), new MeshStandardMaterial({ color: 0xe12823 })),
    )
    const annotated = withMetadata(lamp, (json) => {
      json.asset.extras = {
        title: 'Ruby Lamp',
        author: 'Example Studio',
        description: 'A dimmable bedside light.',
      }
    })
    const external = withMetadata(lamp, (json) => {
      json.images = [{ uri: 'file:///sample.png' }]
    })
    await assert.rejects(inspect(external), /Embed all/)
    await writeFile(first, lamp)
    await writeFile(second, annotated)
    await writeFile(broken, 'incomplete')
    const files = await discover(root, [])
    const ids = files.map((f) => f.id)
    assert.equal(new Set(ids).size, 3)
    assert.equal(
      metadata(
        files.find((f) => f.path === 'Reading Light.GLB'),
        { asset: {} },
        '123',
      ).category,
      'Other',
    )
    const a = await build()
    assert.equal(a.rejected.length, 1)
    assert.equal(a.rows.length, 2)
    const basic = a.rows.find((m) => m.name === 'Reading Light')
    const extra = a.rows.find((m) => m.name === 'Ruby Lamp')
    assert.equal(basic.category, 'Lighting')
    assert.match(basic.description, /Reading Light/)
    assert.equal(extra.author, 'Example Studio')
    assert.equal(extra.category, 'Living Room')
    assert.equal(extra.description, 'A dimmable bedside light.')
    assert.ok(
      basic.triangles > 0 &&
        basic.vertices > 0 &&
        basic.materials > 0 &&
        basic.dimensions.every((n) => n > 0),
    )
    const preview = (id) => join(out, 'public/previews', id + '.webp')
    const download = (id) => join(out, 'public/glb', id + '.glb')
    assert.ok((await readFile(preview(basic.id))).length > 1000)
    assert.deepEqual(await readFile(download(extra.id)), annotated)
    await unlink(broken)
    const b = await build()
    assert.ok(b.report.every((m) => m.status === 'cached'))
    await unlink(second)
    await writeFile(
      first,
      withMetadata(annotated, (json) => {
        json.asset.extras.title = 'Updated Lamp'
        json.nodes[json.scenes[0].nodes[0]].scale = [0.2, 0.2, 0.2]
      }),
    )
    const c = await build()
    assert.equal(c.rows.length, 1)
    assert.equal(c.rows[0].id, basic.id)
    assert.equal(c.rows[0].name, 'Updated Lamp')
    assert.notEqual(c.rows[0].version, basic.version)
    assert.notDeepEqual(c.rows[0].dimensions, basic.dimensions)
    assert.equal(c.report[0].status, 'rendered')
    assert.deepEqual(await readdir(join(out, 'public/glb')), [basic.id + '.glb'])
    assert.deepEqual(await readdir(join(out, 'public/previews')), [basic.id + '.webp'])
    await unlink(first)
    assert.equal((await build()).rows.length, 0)
  },
)

test('Lossless viewer transport restores shared ranges and falls back to the original on a bad stream', async (t) => {
  const base = Uint8Array.from([4, 0, 1, 2, 3]).buffer
  const data = Uint8Array.from([6, 1, 2, 3, 5])
  const input = Buffer.alloc(17)
  input[0] = 6
  input[4] = 5
  input.writeUInt32LE(2, 5)
  input.writeUInt32LE(1, 9)
  input.writeUInt32LE(3, 13)
  const compressed = gzipSync(input)
  const meta = {
    id: 'test',
    bytes: data.length,
    streamBytes: compressed.length,
    tableBytes: 12,
    version: 'v',
  }
  const controller = new AbortController()
  let broken = false,
    received = 0,
    raw = 0
  t.mock.method(globalThis, 'fetch', async (url) => {
    if (url === 'test.glb') {
      raw++
      return new Response(data)
    }
    assert.equal(url, './stream/test.bin?v=v')
    return new Response(broken ? compressed.subarray(0, 5) : compressed)
  })
  t.mock.method(console, 'warn', () => {})
  for (const testFallback of [false, true]) {
    broken = testFallback
    const restored = await fetchModel(
      'test.glb',
      meta,
      controller.signal,
      (n) => {
        received = n
      },
      Promise.resolve(base),
    )
    assert.deepEqual(new Uint8Array(restored), data)
    assert.equal(received, transferSize(meta))
    assert.equal(raw, testFallback ? 1 : 0)
  }
  controller.abort()
  await assert.rejects(
    fetchModel('test.glb', meta, controller.signal, () => {}),
    { name: 'AbortError' },
  )
  assert.equal(raw, 1)
})

test('Byte lanes preserve wraparound, interleaving and untouched bytes', () => {
  const bytes = Buffer.alloc(20)
  bytes.set([4, 250, 12, 251, 5, 255, 2, 99])
  bytes.writeUInt32LE(1, 8)
  bytes.writeUInt32LE(6, 12)
  bytes.writeUInt32LE(2, 16)
  const restored = restoreModel(bytes.buffer, { bytes: 8, tableBytes: 12, laneBytes: 12 })
  assert.deepEqual([...new Uint8Array(restored)], [4, 250, 5, 6, 4, 1, 6, 99])
})
