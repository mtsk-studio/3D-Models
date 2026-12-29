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
export function loaded(truck, cargo, dx = 0) {
  let [g, b] = read(truck),
    [a, d] = read(cargo)
  let ofs = {}
  for (let k of ['bufferViews', 'accessors', 'images', 'textures', 'materials', 'meshes', 'nodes']) {
    ofs[k] = g[k].length
    g[k].push(...a[k])
  }
  for (let v of a.bufferViews) v.byteOffset += b.length
  for (let acc of a.accessors) acc.bufferView += ofs.bufferViews
  for (let i of a.images) i.bufferView += ofs.bufferViews
  for (let t of a.textures) t.source += ofs.images
  for (let m of a.materials) {
    for (let x of ['metallicRoughnessTexture', 'baseColorTexture']) {
      const t = m.pbrMetallicRoughness[x]
      if (t) t.index += ofs.textures
    }
  }
  for (let m of a.meshes)
    for (let q of m.primitives) {
      for (let k in q.attributes) q.attributes[k] += ofs.accessors
      q.indices += ofs.accessors
      q.material += ofs.materials
    }
  for (let u of a.nodes) {
    if (u.mesh != null) u.mesh += ofs.meshes
    if (u.children) u.children = u.children.map((k) => k + ofs.nodes)
  }
  let slot = g.nodes.find((o) => o.name === 'Pallet_Datum')
  slot.children = a.scenes[0].nodes.map((k) => k + ofs.nodes)
  let car = g.nodes.find((x) => x.name === 'Carriage')
  a.nodes[0].translation = [dx, -0.021, 0]
  let parts = [b, d],
    size = b.length + d.length
  for (let j of g.animations) {
    let c = j.channels.find((c) => g.nodes[c.target.node] === car && c.target.path === 'translation')
    if (!c) continue
    let sm = j.samplers[c.sampler],
      ac = g.accessors[sm.output],
      v = g.bufferViews[ac.bufferView],
      samples = new Float32Array(b.buffer, b.byteOffset + v.byteOffset, 3 * ac.count)
    let positions = new Float32Array(3 * ac.count)
    for (let i = 1; i < samples.length; i += 3)
      ((positions[i - 1] = dx), (positions[i] = Math.max(-0.053, -0.021 - 2 * (samples[i] + 0.31))))
    let bv = g.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: positions.byteLength }) - 1
    let output =
      g.accessors.push({ bufferView: bv, componentType: 5126, count: ac.count, type: 'VEC3' }) - 1
    j.channels.push({
      target: { node: slot.children[0], path: 'translation' },
      sampler: j.samplers.push({ input: sm.input, output }) - 1,
    })
    parts.push(new Uint8Array(positions.buffer))
    size += positions.byteLength
  }
  g.buffers[0].byteLength = size
  let result = glb(g, parts)
  return result
}
