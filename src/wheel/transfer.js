import { fetchModel, transferSize } from '../download.js'

// Read only the GLB directory and complete image ranges. Images aren't
// transformed by the geometry codec. Shared images come from the other
// wheel after restoration. Never decode an incomplete or zeroed range.
function prepareImages(info, signal) {
  const images = new Map()
  let queue = null
  function discard() {
    for (const job of images.values()) job.then((image) => image?.close())
    images.clear()
  }
  signal.addEventListener('abort', discard, { once: true })
  function process(bytes, n) {
    if (signal.aborted || !globalThis.createImageBitmap || n < 20) return
    if (queue === null) {
      const header = new DataView(bytes.buffer)
      const end = 20 + header.getUint32(12, true)
      if (n < end + 8) return
      const doc = JSON.parse(new TextDecoder().decode(bytes.subarray(20, end)))
      queue = doc.images
        .flatMap((image, i) => {
          if (info.sharedImages?.[i] >= 0 || image.mimeType !== 'image/webp') return []
          const b = doc.bufferViews[image.bufferView]
          const start = end + 8 + (b.byteOffset || 0)
          return [{ start, end: start + b.byteLength, i }]
        })
        .sort((a, b) => a.start - b.start)
    }
    while (queue.length && queue[0].end <= n) {
      const { start, end, i } = queue.shift()
      const blob = new Blob([bytes.subarray(start, end)], { type: 'image/webp' })
      const ready = createImageBitmap(blob, {
        colorSpaceConversion: 'none',
        premultiplyAlpha: 'none',
      }).catch(() => null)
      images.set(i, ready)
    }
  }
  return { process, images, discard }
}

// Pages expires its HTTP cache after ten minutes. Store the two verified,
// versioned streams independently of the page shell, never the decoded GLBs.
// Storage may be disabled or full. Neither case can prevent opening the rig.
const cacheName = 'mtsk-3d-models-wheels-v1'
export function loadWheels(meta, file, signal, progress) {
  const early = window.__wheelBoot
  if (early) {
    delete window.__wheelBoot
    window.removeEventListener('hashchange', early.stop)
    signal.addEventListener('abort', () => early.cancel.abort(), { once: true })
  }
  const data = {},
    loaded = { front: 0, rear: 0 }
  const store = Promise.resolve()
    .then(() => globalThis.caches?.open(cacheName))
    .catch(() => null)
  const total = transferSize(meta) + (meta.rear ? transferSize(meta.rear) : 0)
  let frame = 0
  function notify() {
    frame = 0
    progress.bytes(loaded.front + loaded.rear, total, 'Loading wheels…')
  }
  function load(info, position, base) {
    let local = null
    async function streamFetch(path, init) {
      const cache = await store
      local = path
      const warm = await early?.requests.get(path)
      early?.requests.delete(path)
      const hit = warm?.hit ?? (warm ? null : await cache?.match(path).catch(() => null))
      signal.throwIfAborted()
      if (hit) return hit
      const res = warm?.res ?? (await fetch(path, { ...init, cache: 'force-cache' }))
      if (cache && res.ok) {
        const saved = cache.put(path, res.clone())
        saved
          .then(async () => {
            const url = new URL(path, location.href)
            for (const req of await cache.keys()) {
              const old = new URL(req.url)
              if (old.pathname === url.pathname && old.href !== url.href) await cache.delete(req)
            }
          })
          .catch(() => {})
      }
      return res
    }
    const predecode = prepareImages(info, signal)
    const task = fetchModel(
      file(info),
      info,
      signal,
      (n) => {
        loaded[position] = n
        if (!frame) frame = requestAnimationFrame(notify)
      },
      base,
      streamFetch,
      predecode.process,
      () => {
        predecode.discard()
        if (local) store.then((cache) => cache?.delete(local)).catch(() => {})
      },
    )
    task.catch(async () => {
      if (local && !signal.aborted) (await store)?.delete(local).catch(() => {})
    })
    task.images = predecode.images
    return task
  }
  data.front = load(meta, 'front')
  if (meta.rear) data.rear = load(meta.rear, 'rear', data.front)
  return data
}
