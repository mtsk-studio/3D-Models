// Geometry and textures already in the base GLB or equipment pack are zero-filled
// before compression. Restore their byte ranges to preserve each original export.
export function inflate(bytes) {
  return new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
}
export function rebuild(data, spec, base, assets) {
  if (data.byteLength !== spec.size) throw Error('Incomplete model')
  const output = new Uint8Array(data)
  for (let [offset, key, start, length] of spec.copy) {
    output.set(new Uint8Array(key ? assets[key] : base, start, length), offset)
  }
  return data
}
export function equipment(base, pack, definitions) {
  const assets = {}
  for (const [key, spec] of Object.entries(definitions)) {
    assets[key] = rebuild(pack.slice(spec.offset, spec.offset + spec.size), spec, base, assets)
  }
  return assets
}
