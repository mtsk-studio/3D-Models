// Injected into the document head so a direct link can fetch the wheel
// streams while styles, the gallery and Three.js are still loading.
export function startWheelRequests(versions) {
  if (location.hash !== '#/chiron-wheel' || typeof DecompressionStream !== 'function') return
  const requests = new Map()
  const cancel = new AbortController()
  const cache = Promise.resolve()
    .then(() => globalThis.caches?.open('mtsk-3d-models-wheels-v1'))
    .catch(() => null)
  for (const [id, version] of versions) {
    if (!version) continue
    const path = './stream/' + id + '.bin?v=' + version
    const task = cache
      .then(async (store) => {
        const hit = await store?.match(path).catch(() => null)
        if (hit) return { hit }
        return {
          res: await fetch(path, {
            signal: cancel.signal,
            cache: 'force-cache',
            priority: id === 'chiron-wheel' ? 'high' : 'auto',
          }),
        }
      })
      .catch(() => null)
    requests.set(path, task)
  }
  const stop = () => {
    if (location.hash !== '#/chiron-wheel') {
      cancel.abort()
      window.removeEventListener('hashchange', stop)
      delete window.__wheelBoot
    }
  }
  window.__wheelBoot = { requests, cancel, stop }
  window.addEventListener('hashchange', stop)
}
