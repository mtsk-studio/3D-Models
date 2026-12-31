import { gzipSync, gunzipSync } from 'node:zlib'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from './catalog.mjs'
import { restoreModel } from '../src/download.js'

// Reorder interleaved geometry into byte lanes, then store differences
// within each lane. This is reversible even for float normals and UVs.
// Only transform whole, ordinary, non-overlapping accessor views.
function packGeometry(input, json, skip) {
  const start = 28 + input.readUInt32LE(12)
  const records = []
  let scratch = Buffer.alloc(0)
  const channels = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
  const sizes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }
  const ordered = (json.accessors || [])
    .filter((a) => a.bufferView != null)
    .sort(
      (a, b) =>
        (json.bufferViews[a.bufferView].byteOffset || 0) -
        (json.bufferViews[b.bufferView].byteOffset || 0),
    )
  let end = start
  for (const a of ordered) {
    const v = json.bufferViews[a.bufferView]
    const offset = start + (v.byteOffset || 0),
      length = v.byteLength
    const stride = v.byteStride || sizes[a.componentType] * channels[a.type]
    if (
      skip.has(offset) ||
      offset < end ||
      length < 384 ||
      !stride ||
      stride > 64 ||
      a.byteOffset ||
      a.sparse ||
      a.count * stride !== length ||
      v.extensions ||
      v.buffer !== 0
    )
      continue
    end = offset + length
    if (scratch.length < length) scratch = Buffer.allocUnsafe(length)
    input.copy(scratch, 0, offset, end)
    let next = offset
    for (let lane = 0; lane < stride; lane++) {
      let previous = 0
      for (let i = lane; i < length; i += stride) {
        const x = scratch[i]
        input[next++] = x - previous
        previous = x
      }
    }
    records.push(offset, length, stride)
  }
  return records
}

function views(bytes, json) {
  const start = 28 + bytes.readUInt32LE(12)
  return json.bufferViews.map(({ byteOffset = 0, byteLength }) => {
    const offset = start + byteOffset
    return { offset, byteLength, hash: digest(bytes.subarray(offset, offset + byteLength)) }
  })
}
export async function writeStream(output, row, bytes, json, base, baseJSON) {
  if (bytes.length < 200000 || !json.bufferViews) return
  const input = Buffer.from(bytes)
  const spans = [],
    skip = new Set()
  if (base) {
    // Both wheels are always loaded together. Reference identical binary
    // views in the front file by byte range, including embedded texture data.
    const original = views(base, baseJSON)
    const sources = new Map(original.map((v) => [v.hash, v.offset]))
    const dest = views(bytes, json)
    for (const { offset, byteLength, hash } of dest) {
      const from = sources.get(hash)
      if (from === undefined || byteLength < 64) continue
      input.fill(0, offset, offset + byteLength)
      skip.add(offset)
      spans.push(from, offset, byteLength)
    }
    const images = baseJSON.images.map((i) => original[i.bufferView].hash)
    row.sharedImages = json.images.map((i) => images.indexOf(dest[i.bufferView].hash))
  }
  const lanes = packGeometry(input, json, skip)
  if (!lanes.length && !spans.length) return
  const entries = lanes.concat(spans)
  const table = Buffer.alloc(entries.length * 4)
  entries.forEach((n, i) => table.writeUInt32LE(n, i * 4))
  const packed = gzipSync(Buffer.concat([input, table]), { level: 7 })
  // Pages already gzips GLBs. Use a second stream only for a clear win.
  if (packed.length > gzipSync(bytes, { level: 9 }).length * 0.94) return
  row.streamBytes = packed.length
  row.streamVersion = digest(packed).slice(0, 16)
  row.tableBytes = table.length
  row.laneBytes = lanes.length * 4
  // Reject any representation that fails a byte-exact round trip.
  const raw = gunzipSync(packed)
  const restored = restoreModel(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), row, base)
  if (!bytes.equals(Buffer.from(restored))) throw Error('Lossless stream mismatch for ' + row.id)
  await writeFile(join(output, 'stream', row.id + '.bin'), packed)
}
