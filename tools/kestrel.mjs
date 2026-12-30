import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from './catalog.mjs'

// These two audited standalone pages also ship in the full download. Only
// accept the pinned payloads, never arbitrary HTML supplied by a GLB upload.
const pages = [
  ['Hangar.html', 'kestrel', 'e393f51c600413468a3d4be612cc6049fcc94bd079962ad1f4d32f779ce3e5ef'],
  ['Fly.html', 'kestrel-flight', '735c9dbc5401cd4862be1d65ad150a1b684174ac33071a3c99d5735bff7ed90b'],
]

export function kestrelPages(bytes, json) {
  const start = 28 + bytes.readUInt32LE(12)
  const entries = json.asset?.extras?.kestrel?.files
  return pages.map(([name, id, checksum]) => {
    const view = json.bufferViews[entries?.[name]?.bufferView]
    if (!view || view.buffer !== 0 || view.name !== name)
      throw Error('Missing Kestrel application ' + name)
    const offset = start + (view.byteOffset ?? 0)
    const data = bytes.subarray(offset, offset + view.byteLength)
    if (digest(data) !== checksum) throw Error('Unreviewed Kestrel application ' + name)
    return { id, data, version: checksum.slice(0, 16) }
  })
}

export async function prepareKestrel(bytes, json, output) {
  const [model, flight] = kestrelPages(bytes, json)
  for (const page of [model, flight])
    await writeFile(join(output, 'interactive', page.id + '.html'), page.data)
  return {
    viewerBytes: model.data.length,
    viewerVersion: model.version,
    flightBytes: flight.data.length,
    flightVersion: flight.version,
  }
}
