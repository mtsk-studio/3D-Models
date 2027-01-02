import { zipSync } from 'three/addons/libs/fflate.module.js'
import { offlineModel } from '../last-orbit/package.mjs'
import { prepareKestrel } from './kestrel.mjs'
import { writeStream } from './streams.mjs'
import { gzipSync } from 'node:zlib'
import { mkdir, readFile, writeFile, copyFile, readdir, unlink, appendFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { discover, inspect, metadata, digest, verifyGeometry } from './catalog.mjs'
import { createCaptioner } from './captions.mjs'
import { readModel } from './read-model.mjs'
import { measure } from '../src/metrics.js'
import { startRenderer } from './browser.mjs'

const catalog = JSON.parse(await readFile('tools/featured.json', 'utf8'))
const fingerprint = digest(
  (
    await Promise.all(
      [
        'tools/thumbnail.js',
        'tools/browser.mjs',
        'src/viewer.js',
        'src/shadow.js',
        'src/decoders.js',
        'src/metrics.js',
        'package-lock.json',
      ].map((file) => readFile(file, 'utf8')),
    )
  ).join('\n'),
)
function previewOK(image) {
  return (
    image?.length > 100 &&
    image.toString('ascii', 0, 4) === 'RIFF' &&
    image.toString('ascii', 8, 12) === 'WEBP' &&
    image.readUInt32LE(4) + 8 === image.length
  )
}
async function optional(file) {
  try {
    return await readFile(file)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
}
async function loadCached(path) {
  const [preview, data] = await Promise.all([optional(path + '.webp'), optional(path + '.json')])
  if (!previewOK(preview) || !data) return
  try {
    const { stats, checksum } = JSON.parse(data)
    if (
      checksum === digest(preview) &&
      stats?.vertices > 0 &&
      Number.isFinite(stats.triangles) &&
      stats.dimensions?.length === 3 &&
      stats.dimensions.every(Number.isFinite)
    )
      return { stats, preview }
  } catch {} // Regenerate incomplete caches after a cancelled build.
}
async function assets(output) {
  for (const path of ['previews', 'glb', 'interactive', 'stream'])
    await mkdir(join(output, path), { recursive: true })
  for (const file of [
    'mark.svg',
    'THIRD-PARTY-NOTICES.txt',
    'interactive/port-azura.html',
    'interactive/grip.html',
    'interactive/last-orbit.html',
    'interactive/nightshift.html',
    'interactive/nocturne.html',
  ])
    await copyFile(join('public', file), join(output, file))
}
const safe = (value) =>
  String(value)
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replaceAll('::', '∶∶')
    .slice(0, 300)
export async function generate({
  root = resolve(process.env.MODEL_ROOT || '../library'),
  out = resolve('.gallery'),
  cache = resolve('.preview-cache'),
  editorial = catalog,
  vision = false,
  summary = process.env.GITHUB_STEP_SUMMARY,
} = {}) {
  const output = join(out, 'public')
  const files = await discover(root, editorial)
  // The rear GLB is an alternative in the same inspector. Keep both download URLs.
  const front = files.find((f) => f.curated?.rig === 'chiron-wheel')
  const rear = files.find((f) => f.id === front?.curated.rear?.id)
  const rows = [],
    rejected = [],
    report = []
  await assets(output)
  await mkdir(cache, { recursive: true })
  let renderer
  const captions = createCaptioner({ cache, enabled: vision })
  function reject(file, error) {
    const reason = safe(error.message)
    const path = safe(file.path)
    rejected.push({ path, reason })
    console.warn('Skipped ' + path + ' — ' + reason)
    if (summary && process.env.GITHUB_ACTIONS)
      console.warn('::warning::' + (path + ' — ' + reason).replaceAll('%', '%25'))
  }
  try {
    for (const file of files) {
      if (file === rear) continue
      const bytes = await readFile(join(root, file.path))
      let parsed
      try {
        parsed = await inspect(bytes)
      } catch (error) {
        reject(file, error)
        continue
      }
      const { json, warnings } = parsed
      const hash = digest(bytes)
      const artwork =
        file.curated?.hash === hash ? await optional(join('public/previews', file.id + '.webp')) : null
      // A replacement keeps the URL, but never inherits the old subject's text.
      const row = metadata(file.curated?.hash === hash ? file : { ...file, curated: null }, json, hash)
      const key = digest(JSON.stringify([fingerprint, hash, row.background, row.view]))
      const path = join(cache, key)
      let result, status
      if (previewOK(artwork)) {
        const scene = await readModel(bytes)
        result = { stats: measure(scene), preview: artwork }
        status = 'studio'
      } else if ((result = await loadCached(path))) {
        status = 'cached'
      } else {
        renderer ??= await startRenderer()
        try {
          result = await renderer.render(bytes, row)
          if (!previewOK(result.preview)) throw Error('No WebP generated')
        } catch (error) {
          if (
            /WebGL 2 unavailable|capture is not a function|browser has been closed/i.test(error.message)
          )
            throw error
          reject(file, error)
          continue
        }
        await writeFile(path + '.webp', result.preview)
        await writeFile(
          path + '.json',
          JSON.stringify({ stats: result.stats, checksum: digest(result.preview) }),
        )
        status = 'rendered'
      }
      try {
        verifyGeometry(json, result.stats)
      } catch (error) {
        reject(file, error)
        continue
      }
      Object.assign(row, result.stats, { bytes: bytes.length })
      // An updated thumbnail can ship independently of the model.
      row.previewVersion = digest(result.preview).slice(0, 16)
      // The controls can change without a GLB revision, especially for touch fixes.
      if (['last-orbit', 'grip', 'nightshift', 'nocturne', 'port-azura'].includes(row.rig)) {
        const html = await readFile(join(output, 'interactive', row.rig + '.html'))
        row.viewerVersion = digest(html).slice(0, 16)
        row.viewerBytes = html.byteLength
        if (row.rig === 'last-orbit') {
          const standalone = offlineModel(html, bytes)
          row.offlineBytes = Buffer.byteLength(standalone)
          await writeFile(join(output, 'interactive', 'last-orbit-offline.html'), standalone)
          const bundle = zipSync({ 'Last Orbit.html': Buffer.from(standalone) }, { level: 5 })
          await writeFile(join(output, 'interactive', 'Last-Orbit.zip'), bundle)
        }
      }
      if (file === front && rear) {
        if (row.rig !== 'chiron-wheel') throw Error('Front wheel release does not match the inspector')
        const data = await readFile(join(root, rear.path))
        const version = digest(data)
        if (version !== front.curated.rear.hash)
          throw Error('Rear wheel release does not match the inspector')
        const validated = await inspect(data)
        const scene = await readModel(data)
        const stats = measure(scene)
        verifyGeometry(validated.json, stats)
        if (!validated.json.animations?.some((a) => a.name === 'Parking brake'))
          throw Error('Rear parking brake clip missing')
        row.rear = {
          id: rear.id,
          filename: rear.id + '.glb',
          bytes: data.length,
          version: version.slice(0, 16),
          ...stats,
        }
        await writeStream(output, row.rear, data, validated.json, bytes, json)
        await writeFile(join(output, 'glb', row.rear.filename), data)
        report.push({
          id: rear.id,
          status: 'rear wheel option',
          warnings: validated.warnings,
          caption: 'provided',
        })
      }
      if (row.rig === 'kestrel') Object.assign(row, await prepareKestrel(bytes, json, output))
      const caption = await captions.apply(row, json, hash, result.preview)
      if (caption !== 'provided')
        console.log(
          'Catalog ' +
            row.id +
            ' (' +
            caption +
            ') ' +
            safe(row.category) +
            ' · ' +
            safe(row.description),
        )
      await writeFile(join(output, 'glb', file.id + '.glb'), bytes)
      await writeFile(join(output, 'previews', file.id + '.webp'), result.preview)
      if (row.rig === 'titan') {
        // Preserve the previous simulator URL for cached builds.
        const packed = gzipSync(bytes, { level: 9 })
        await writeFile(join(output, 'titan.bin'), packed)
        row.packedBytes = packed.length
      }
      if (!row.viewerBytes && !['ascend', 'kestrel'].includes(row.rig))
        await writeStream(output, row, bytes, json)
      rows.push(row)
      report.push({ id: file.id, status, warnings, caption })
      console.log(
        'Model ' +
          safe(file.path) +
          ' → ' +
          row.id +
          ' (' +
          status +
          ', ' +
          row.triangles +
          ' triangles, ' +
          warnings +
          ' warnings)',
      )
    }
  } finally {
    await captions.close()
    await renderer?.close()
  }
  if (summary) {
    const lines = [
      '## Gallery build',
      '',
      rows.length + ' models ready · ' + rejected.length + ' skipped',
      '',
      ...report.map(
        ({ id, status, warnings, caption }) =>
          '- ' +
          id +
          ' — ' +
          status +
          ' · text ' +
          caption +
          (warnings ? ' · ' + warnings + ' validation warnings' : ''),
      ),
      ...rejected.map(
        ({ path, reason }) =>
          '- Skipped ' + (path + ' — ' + reason).replace(/[^\p{L}\p{N} ./_-]/gu, ' '),
      ),
    ]
    await appendFile(summary, lines.join('\n') + '\n')
  }
  if (files.length && !rows.length)
    throw Error('No usable GLBs. The previous deployment will stay live.')
  // Remove just the generated files that no longer occur in the source tree.
  const valid = new Set(rows.flatMap((m) => (m.rear ? [m.id, m.rear.id] : [m.id])))
  const streams = new Set(
    rows
      .flatMap((m) => [m, m.rear])
      .filter((m) => m?.streamBytes)
      .map((m) => m.id),
  )
  for (const [dir, ext] of [
    ['stream', '.bin'],
    ['glb', '.glb'],
    ['previews', '.webp'],
  ]) {
    for (const name of await readdir(join(output, dir))) {
      if (name.endsWith(ext) && !(ext === '.bin' ? streams : valid).has(name.slice(0, -ext.length)))
        await unlink(join(output, dir, name))
    }
  }
  await writeFile(join(out, 'catalog.json'), JSON.stringify(rows, null, 2) + '\n')
  await copyFile(join(out, 'catalog.json'), join(output, 'catalog.json'))
  return { rows, rejected, report }
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)
  await generate({ vision: process.env.GALLERY_VISION === 'true' })
