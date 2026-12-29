function read(buf) {
  const b = new Uint8Array(buf),
    v = new DataView(b.buffer, b.byteOffset, b.byteLength),
    n = v.getUint32(12, true)
  return [JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + n))), b.subarray(28 + n)]
}
function glb(g, parts) {
  let s = new TextEncoder().encode(JSON.stringify(g)),
    n = (s.length + 3) & ~3,
    len = g.buffers[0].byteLength
  let out = new Uint8Array(28 + n + len)
  new Uint32Array(out.buffer, 0, 5).set([0x46546c67, 2, out.length, n, 0x4e4f534a])
  out.set(s, 20)
  out.fill(32, 20 + s.length, 20 + n)
  new Uint32Array(out.buffer, 20 + n, 2).set([len, 0x004e4942])
  let k = n + 28
  for (let b of parts) {
    out.set(b, k)
    k += (b.byteLength + 3) & ~3
  }
  return out
}
function pack(buf, id = '', state = 0) {
  const [g, bin] = read(buf)
  let arrays = {},
    parts = [],
    size = 0
  function get(k, i) {
    let d = (arrays[k] ??= new Map())
    if (d.has(i)) return d.get(i)
    let j = d.size,
      a = g[k][i]
    d.set(i, j)
    if (k === 'nodes') {
      if (a.children) a.children = a.children.map((i) => get('nodes', i))
      if (a.mesh != null) a.mesh = get('meshes', a.mesh)
    }
    if (k === 'meshes')
      for (let p of a.primitives) {
        for (let n in p.attributes) p.attributes[n] = get('accessors', p.attributes[n])
        p.indices = get('accessors', p.indices)
        p.material = get('materials', p.material)
      }
    if (k === 'materials') {
      let m = a.pbrMetallicRoughness
      if (state >= 2) {
        if (a.extras?.worn !== undefined) m.baseColorTexture.index = a.extras.worn
        let tint = state === 2 ? [0.794, 0.738, 0.641] : [0.586, 0.558, 0.472]
        m.baseColorFactor = m.baseColorFactor.map((v, j) => v * (tint[j] || 1))
      }
      delete a.extras
      for (let t of [m.baseColorTexture, m.metallicRoughnessTexture, a.normalTexture])
        if (t) t.index = get('textures', t.index)
    }
    if (k === 'textures') a.source = get('images', a.source)
    if (k === 'images' || k === 'accessors') a.bufferView = get('bufferViews', a.bufferView)
    if (k === 'bufferViews') {
      let b = a.byteOffset || 0
      parts.push(bin.subarray(b, b + a.byteLength))
      a.byteOffset = size
      size += (a.byteLength + 3) & ~3
    }
    return j
  }
  let sc = g.scenes[0]
  sc.nodes = sc.nodes.filter((i) => {
    let a = g.nodes[i]
    return id
      ? a.extras.id === id
      : a.extras.state === 0 || a.extras.state === state || (a.extras.state === 2 && state === 3)
  })
  if (!sc.nodes.length) throw Error('Asset not found')
  if (id) {
    let o = g.nodes[sc.nodes[0]]
    delete o.translation
    delete o.rotation
  }
  sc.nodes = sc.nodes.map((i) => get('nodes', i))
  g.animations = g.animations.filter((a) => arrays.nodes.has(a.channels[0].target.node))
  for (let a of g.animations) {
    a.channels[0].target.node = get('nodes', a.channels[0].target.node)
    let s = a.samplers[0]
    s.input = get('accessors', s.input)
    s.output = get('accessors', s.output)
  }
  if (!g.animations.length) delete g.animations
  for (let k of ['nodes', 'meshes', 'accessors', 'bufferViews', 'images', 'textures', 'materials']) {
    let v = arrays[k]
    if (v) g[k] = [...v.keys()].map((i) => g[k][i])
    else delete g[k]
  }
  g.buffers[0].byteLength = size
  g.asset.extras = { look: ['Clean', 'Occupied', 'Abandoned', 'Aftermath'][state], units: 'metres' }
  return glb(g, parts)
}
export { pack, read }

// conditions.bin stores the combined GLB header, one signed offset per
// buffer view, then only the bytes missing from the public Occupied GLB.
// Non-negative offsets reference the Occupied binary chunk. A -1 consumes
// the next view from the tail. GLB alignment padding is always zero.
export async function restore(occupied, patch) {
  const stream = new Blob([patch]).stream().pipeThrough(new DecompressionStream('gzip'))
  const delta = await new Response(stream).arrayBuffer()
  const data = new DataView(delta)
  const out = new Uint8Array(data.getUint32(8, true))
  const header = data.getUint32(12, true) + 28
  out.set(new Uint8Array(delta, 0, header))
  const [g] = read(out.buffer)
  const [, base] = read(occupied)
  let extra = header + 4 * g.bufferViews.length
  for (const [i, v] of g.bufferViews.entries()) {
    const offset = data.getInt32(header + 4 * i, true)
    const chunk =
      offset < 0
        ? new Uint8Array(delta, extra, v.byteLength)
        : base.subarray(offset, offset + v.byteLength)
    if (chunk.length !== v.byteLength) throw Error('Mismatched Haven asset')
    out.set(chunk, header + (v.byteOffset || 0))
    if (offset < 0) extra += v.byteLength
  }
  if (extra !== delta.byteLength) throw Error('Invalid Haven conditions')
  return out.buffer
}
