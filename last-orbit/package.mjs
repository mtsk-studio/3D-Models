import { readFile } from 'node:fs/promises'

// Keep nonstandard playback data in glTF extras. As in Kestrel, the
// embedded HTML is never executed from an arbitrary user-supplied file.
export async function packModel(glb, html) {
  const start = 20 + glb.readUInt32LE(12)
  const json = JSON.parse(glb.toString('utf8', 20, start))
  const bin = [glb.subarray(start + 8)]
  const files = []
  let offset = bin[0].length
  function attach(name, mimeType, data) {
    const bufferView =
      json.bufferViews.push({ name, buffer: 0, byteOffset: offset, byteLength: data.length }) - 1
    files.push({ name, mimeType, bufferView })
    const pad = (4 - (data.length % 4)) % 4
    bin.push(data, Buffer.alloc(pad))
    offset += data.length + pad
  }
  attach('Last Orbit.html', 'text/html', await readFile(html))
  for (const name of ['Awakened', 'Eclipse', 'Supernova', 'Lightning']) {
    attach(name + '.mp3', 'audio/mpeg', await readFile('last-orbit/' + name + '.mp3'))
  }
  json.asset.extras = {
    ...json.asset.extras,
    lastOrbit: {
      files,
      version: 1,
      states: ['Dormant', 'Awakened', 'Eclipse', 'Supernova'],
      supernova: { impact: 0.65, fadeStart: 1.91, fadeEnd: 2.39, lightningLoop: [2.5, 7] },
    },
  }
  json.buffers[0].byteLength = offset
  const raw = Buffer.from(JSON.stringify(json))
  const chunk = Buffer.concat([raw, Buffer.alloc((4 - (raw.length % 4)) % 4, 32)])
  const header = Buffer.from(glb.subarray(0, 20)),
    bh = Buffer.from(glb.subarray(start, start + 8))
  header.writeUInt32LE(28 + offset + chunk.length, 8)
  header.writeUInt32LE(chunk.length, 12)
  bh.writeUInt32LE(offset, 0)
  return Buffer.concat([header, chunk, bh, ...bin])
}

// The download is an offline viewer containing a byte-identical copy of
// the model. No CDN, sidecar, network request or local server is required.
export function offlineModel(html, bytes) {
  const marker = '<!--MODEL-->'
  const page = html.toString('utf8')
  if (!page.includes(marker)) throw Error('Missing model slot')
  return page.replace(
    marker,
    '<script id="modelBytes" type="application/octet-stream">' + bytes.toString('base64') + '</script>',
  )
}
