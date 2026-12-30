import { transferLabel } from './download.js'

// Bytes cover the transfer portion only. Parsing, building and the first frame
// are separate milestones. Never advance the meter based on elapsed time.
export function trackLoading(signal, report) {
  let last = 0
  function stage(value, label, amount = '') {
    if (signal.aborted || value < last || last === 100) return
    last = value
    report({ value, label, amount })
  }
  stage(null, 'Opening viewer…')
  return {
    stage,
    bytes(loaded, total, label = 'Downloading model…') {
      if (!loaded) return
      const value = Math.max(1, Math.floor((85 * loaded) / total))
      stage(value, loaded === total ? 'Preparing scene…' : label, transferLabel(loaded, total).amount)
    },
    async finish() {
      stage(100, 'Ready')
      await paint()
      signal.throwIfAborted()
    },
  }
}

// Give the browser a chance to show even a cached transfer before synchronous
// Three.js setup. Hidden tabs may suspend animation frames.
export function paint() {
  return new Promise((resolve) => {
    if (document.hidden) return resolve()
    requestAnimationFrame(() => setTimeout(resolve, 0))
  })
}
