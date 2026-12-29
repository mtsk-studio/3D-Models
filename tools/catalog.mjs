import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readdir, lstat } from 'node:fs/promises'
import { posix } from 'node:path'
import { validateBytes } from 'gltf-validator'

export const digest = (input) => createHash('sha256').update(input).digest('hex')
const backgrounds = ['#deddf6', '#ffe3c2', '#cce9e0', '#d8e6fa', '#f8dce0', '#e6ebcb']
const excluded = new Set(['node_modules', '.git', 'dist', '.gallery', '.preview-cache'])
const safeText = (value, max) =>
  typeof value === 'string'
    ? value
        .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : ''
const words = (text) =>
  text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/(^|\s)\p{L}/gu, (s) => s.toUpperCase())
const stem = (path) => posix.basename(path).slice(0, -4)
function slug(text) {
  return text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 68)
    .replace(/^-|-$/g, '')
}
function git(root, args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
  })
}
async function walk(root, dir = '') {
  const result = []
  for (const file of await readdir(posix.join(root, dir), { withFileTypes: true })) {
    if (excluded.has(file.name)) continue
    const path = posix.join(dir, file.name)
    if (file.isFile() && /\.glb$/i.test(path)) result.push(path)
    if (file.isDirectory()) result.push(...(await walk(root, path)))
  }
  return result
}

// Work from the repository snapshot, including untracked files in local development.
// Archives downloaded without .git use the filesystem instead.
export async function discover(root, editorial) {
  let paths,
    tracked = new Map()
  try {
    if (git(root, ['rev-parse', '--show-prefix']).trim()) throw Error('Not a Git root')
    paths = git(root, [
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
      '--',
      ':(icase)*.glb',
    ])
      .split('\0')
      .filter(Boolean)
    // A folder move should not promote older assets above genuine new uploads.
    const history = git(root, [
      'log',
      '--reverse',
      '--format=commit:%ct',
      '--name-status',
      '-z',
      '--find-renames=100%',
      '--',
      ':(icase)*.glb',
    ]).split('\0')
    let time
    for (let i = 0; i < history.length; i++) {
      const status = history[i].trim()
      if (!status) continue
      if (status.startsWith('commit:')) {
        time = Number(status.slice(7))
        continue
      }
      const path = history[++i]
      if (status === 'R100') {
        tracked.set(history[++i], tracked.get(path) ?? time)
        tracked.delete(path)
      } else if (status === 'D') tracked.delete(path)
      else tracked.set(path, time)
    }
  } catch {
    paths = await walk(root)
  }
  const files = []
  const unique = new Set(paths)
  for (const path of unique) {
    if (path.split('/').some((name) => excluded.has(name))) continue
    const stat = await lstat(posix.join(root, path)).catch((e) => {
      if (e.code !== 'ENOENT') throw e
    })
    if (!stat?.isFile()) continue
    // The GLB directory owns the original gallery URLs. Root uploads remain supported.
    const filename = posix.basename(path)
    const primary = 'public/glb/' + filename
    const inLibrary = path === primary || (path === filename && !unique.has(primary))
    const base = slug(stem(path))
    const canonical = inLibrary && filename === base + '.glb' && base.length > 0
    // Preserve canonical paths. Qualify other files so a new namesake can never steal a URL.
    const id = canonical ? base : (base || 'model') + '-' + digest(path).slice(0, 10)
    const index = editorial.findIndex((entry) => entry.id === id)
    const curated = editorial[index]
    files.push({
      path,
      id,
      curated,
      index,
      updated: tracked.get(path) ?? Math.floor(stat.mtimeMs / 1000),
    })
  }
  const ids = new Set()
  for (const file of files) {
    if (ids.has(file.id)) file.id += '-' + digest(file.path).slice(0, 12)
    ids.add(file.id)
  }
  return files.sort(
    (a, b) => b.updated - a.updated || a.index - b.index || a.path.localeCompare(b.path, 'en'),
  )
}

export async function inspect(bytes) {
  if (
    bytes.length < 20 ||
    bytes.toString('ascii', 0, 4) !== 'glTF' ||
    bytes.readUInt32LE(4) !== 2 ||
    bytes.readUInt32LE(8) !== bytes.length ||
    bytes.toString('ascii', 16, 20) !== 'JSON'
  ) {
    throw Error('Expected a complete binary glTF 2.0 file. Check the upload or Git LFS pointer.')
  }
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
  // Preflight resource references before any renderer sees the file.
  for (const obj of [...(json.images || []), ...(json.buffers || [])]) {
    if (obj.uri !== undefined && !/^data:/i.test(obj.uri))
      throw Error('Embed all buffers and images in this GLB before uploading.')
  }
  const { issues } = await validateBytes(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length), {
    maxIssues: 2000,
  })
  if (issues.numErrors)
    throw Error('Invalid glTF — ' + issues.messages.find((m) => m.severity === 0)?.message)
  return { json, warnings: issues.numWarnings }
}

// Check the renderer and cached measurements against the default scene's accessor counts.
// Count a reused mesh once per node, and handle non-indexed triangles as well as indexed ones.
export function verifyGeometry(json, stats) {
  let vertices = 0,
    triangles = 0
  const pending = [...(json.scenes?.[json.scene ?? 0]?.nodes || [])]
  while (pending.length) {
    const node = json.nodes[pending.pop()]
    if (node.children) pending.push(...node.children)
    if (node.mesh == null) continue
    // Leave other topology and extension-specific draw rules to the glTF loader.
    if (node.extensions?.EXT_mesh_gpu_instancing || node.extensions?.KHR_node_visibility) return
    for (const primitive of json.meshes[node.mesh].primitives) {
      if ((primitive.mode ?? 4) !== 4) return
      const position = primitive.attributes.POSITION
      if (position == null) return
      vertices += json.accessors[position].count
      triangles += json.accessors[primitive.indices ?? position].count / 3
    }
  }
  if (vertices !== stats.vertices || triangles !== stats.triangles)
    throw Error(
      'GLB counts disagree with the renderer: expected ' +
        vertices +
        ' vertices and ' +
        triangles +
        ' triangles',
    )
}

export function metadata(file, json, hash) {
  const authored = file.curated
  const scene = json.scenes?.[json.scene ?? 0]
  const extras = { ...json.asset?.extras, ...scene?.extras }
  const name =
    authored?.name ||
    safeText(extras.title, 96) ||
    safeText(extras.name, 96) ||
    safeText(words(stem(file.path)), 96) ||
    'Untitled Model'
  const parent = posix.basename(posix.dirname(file.path))
  const folder = /^(public|glb|models?|uploads?|assets|\.)$/i.test(parent) ? '' : words(parent)
  const category = authored?.category || safeText(extras.category, 32) || safeText(folder, 32) || 'Other'
  const description = authored?.description || safeText(extras.description, 500)
  const printable = (v) => safeText(v, 100) || undefined
  return {
    id: file.id,
    name,
    category: category === 'All models' ? 'Other' : category,
    description,
    filename: posix.basename(file.path),
    background:
      authored?.background ||
      backgrounds[parseInt(digest(file.path).slice(0, 6), 16) % backgrounds.length],
    view: authored?.view || [29, 19],
    version: hash.slice(0, 16),
    materials: json.materials?.length || 0,
    meshes: json.meshes?.length || 0,
    textures: json.textures?.length || 0,
    animations: json.animations?.length || 0,
    skins: json.skins?.length || 0,
    generator: printable(json.asset?.generator),
    author: printable(extras.author || extras.creator),
    copyright: printable(json.asset?.copyright),
    compression: (json.extensionsUsed || []).flatMap(
      (key) =>
        ({
          KHR_draco_mesh_compression: ['Draco'],
          EXT_meshopt_compression: ['Meshopt'],
          KHR_meshopt_compression: ['Meshopt'],
          KHR_texture_basisu: ['KTX2'],
        })[key] || [],
    ),
  }
}

export function describe(row) {
  const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : word === 'mesh' ? 'es' : 's')
  const parts = [plural(row.meshes, 'mesh'), plural(row.materials, 'material')]
  if (row.textures) parts.push(plural(row.textures, 'texture'))
  if (row.animations) parts.push(plural(row.animations, 'animation'))
  return (
    'This ' +
    (row.skins ? 'rigged ' : '') +
    'GLB contains ' +
    new Intl.ListFormat('en').format(parts) +
    '.'
  )
}
