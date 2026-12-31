import { fetchModel, transferSize } from '../download.js'

// Pages expires its HTTP cache after ten minutes. Store the two verified,
// versioned streams independently of the page shell, never the decoded GLBs.
// Storage may be disabled or full. Neither case can prevent opening the rig.
const cacheName = 'mtsk-3d-models-wheels-v1'
export function loadWheels(meta, file, signal, progress) {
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
      const hit = await cache?.match(path).catch(() => null)
      signal.throwIfAborted()
      if (hit) return hit
      const res = await fetch(path, { ...init, cache: 'force-cache' })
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
    )
    task.catch(async () => {
      if (local && !signal.aborted) (await store)?.delete(local).catch(() => {})
    })
    return task
  }
  data.front = load(meta, 'front')
  if (meta.rear) data.rear = load(meta.rear, 'rear', data.front)
  return data
}
